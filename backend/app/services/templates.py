"""Simple-part templates: a few sizes in, the part's shape, stock, route and estimated times out.

The times come from plain cutting rules (metal to remove over a removal rate, the turned surface over
feed times cutting speed, holes over drill feed), then are tuned by how the shop's real logged runs
compared with these rules on earlier jobs made from a template.
"""

import itertools
import math
import re
from dataclasses import dataclass
from statistics import median

# ---- the five shapes ----
# each size: key, label, required. Sizes are mm; "n" is a count.
DIMS: dict[str, list[tuple[str, str, bool]]] = {
    "shaft": [("d", "Diameter", True), ("L", "Length", True), ("d2", "Step diameter", False),
              ("l2", "Step length", False)],
    "bush": [("D", "Outside diameter", True), ("d", "Bore", True), ("L", "Length", True)],
    "spacer": [("D", "Outside diameter", True), ("d", "Bore", True), ("T", "Thickness", True)],
    "flange": [("D", "Outside diameter", True), ("T", "Flange thickness", True), ("d", "Bore", True),
               ("h", "Hub diameter", False), ("H", "Hub length", False), ("n", "Bolt holes", False),
               ("pcd", "Hole circle (PCD)", False), ("hd", "Hole diameter", False)],
    "pin": [("d", "Diameter", True), ("L", "Length overall", True), ("hD", "Head diameter", False),
            ("k", "Head length", False)],
}  # fmt: skip
NAMES = {"shaft": "Shaft", "bush": "Bush", "spacer": "Spacer", "flange": "Flange", "pin": "Pin"}

# the usual route, as built in; the shop can change it. turn_pct / drill_pct: this operation's share
# of the part's turning and drilling time.
ROUTES: dict[str, list[dict]] = {
    "shaft": [
        {"name": "Face, turn OD first end", "machine_type": "lathe", "setup_min": 45, "turn_pct": 55, "drill_pct": 0},
        {"name": "Face to length, turn second end", "machine_type": "lathe", "setup_min": 30, "turn_pct": 45, "drill_pct": 0},
    ],
    "bush": [
        {"name": "Face, drill, bore, turn OD, part off", "machine_type": "lathe", "setup_min": 45, "turn_pct": 85, "drill_pct": 0},
        {"name": "Face back to length, chamfer", "machine_type": "lathe", "setup_min": 20, "turn_pct": 15, "drill_pct": 0},
    ],
    "spacer": [
        {"name": "Face, drill, bore, turn OD, part off", "machine_type": "lathe", "setup_min": 40, "turn_pct": 100, "drill_pct": 0},
    ],
    "flange": [
        {"name": "Face, turn OD and hub, bore", "machine_type": "lathe", "setup_min": 50, "turn_pct": 70, "drill_pct": 0},
        {"name": "Turn back face to thickness", "machine_type": "lathe", "setup_min": 30, "turn_pct": 30, "drill_pct": 0},
        {"name": "Drill bolt holes on PCD", "machine_type": "vmc", "setup_min": 40, "turn_pct": 0, "drill_pct": 100},
    ],
    "pin": [
        {"name": "Turn head and shank, chamfer, part off", "machine_type": "lathe", "setup_min": 40, "turn_pct": 100, "drill_pct": 0},
    ],
}  # fmt: skip

# ---- materials ----
# class: label, rough removal rate cm³/min, cutting speed m/min (carbide turning)
MATERIALS = {
    "carbon": ("carbon steel", 30, 200),
    "alloy": ("alloy steel", 20, 160),
    "stainless": ("stainless steel", 12, 130),
    "aluminium": ("aluminium", 90, 400),
    "brass": ("brass", 60, 250),
    "cast_iron": ("cast iron", 25, 150),
}
_KEYWORDS = [  # first match wins
    ("stainless", r"\bss\b|stainless|\b(aisi|sus) ?(30[34]|316l?|410)\b|\b316l\b|\b17-?4 ?ph\b"),
    ("aluminium", r"\bal\b|alum|\b60[68]1\b|\b70[57]5\b|\bha?e?30\b"),
    ("brass", r"brass|bronze|\bcuzn|\bgunmetal"),
    ("cast_iron", r"cast iron|\bci\b|\bfg ?[0-9]|\bsg ?[0-9]|grey iron"),
    (
        "alloy",
        r"\ben ?(19|24|36|353|354)\b|\b20mncr5\b|\b42crmo4?\b|\b4140\b|\b4340\b|\bcr ?mo\b|alloy",
    ),
    ("carbon", r"\ben ?(1a|3|8|9|43)\b|\bms\b|mild|\bc ?45\b|\bc ?20\b|\b10[24]5\b|steel"),
]

FEED = 0.12  # mm/rev, finish turning
DRILL_FEED = 0.10  # mm/rev
DRILL_SPEED = 0.35  # drill cutting speed as a share of the turning speed
CUT_OVERHEAD = 1.3  # approach, retract and rapids on top of cutting time
HANDLING_MIN = 0.3  # load, unload and clamp, each operation, each part
STOCK_ALLOWANCE = 2.0  # mm on diameter over the largest finished diameter
LENGTH_ALLOWANCE = 5.0  # mm per part: facing both ends and the parting tool
BARS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 32, 36, 40, 45, 50, 55, 60, 65, 70, 75, 80,
        90, 100, 110, 120, 130, 140, 150, 160, 180, 200, 220, 250, 280, 300, 350, 400]  # fmt: skip


def _match(material: str) -> str | None:
    text = material.lower()
    return next((cls for cls, pat in _KEYWORDS if re.search(pat, text)), None)


def material_class(material: str) -> str:
    return _match(material) or "carbon"


def material_known(material: str) -> bool:
    """False when the text names no material the rules know (it is then timed as carbon steel)."""
    return _match(material) is not None


class SizeError(ValueError):
    """Sizes that do not make a part; the message names the size and is shown as it is."""

    def __init__(self, field: str, message: str):
        super().__init__(message)
        self.field = field


@dataclass
class Shape:
    # revolved profile, from z=0 up: (z0, z1, outer radius, bore radius)
    segments: list[tuple[float, float, float, float]]
    holes: tuple[int, float, float] | None  # count, hole circle diameter, hole diameter
    hole_depth: float

    @property
    def length(self) -> float:
        return self.segments[-1][1]

    @property
    def max_dia(self) -> float:
        return 2 * max(s[2] for s in self.segments)


def shape(kind: str, dims: dict[str, float]) -> Shape:
    """The part's profile from its sizes, checking that they make a part."""
    if kind not in DIMS:
        raise SizeError("kind", f"No template called {kind}")
    g = {k: float(v) for k, v in dims.items() if v is not None}
    labels = {k: label for k, label, _ in DIMS[kind]}
    for k, label, required in DIMS[kind]:
        if required and k not in g:
            raise SizeError(k, f"{label} is needed")
        if k in g and g[k] <= 0 and not (k in ("d2", "l2", "h", "H", "n", "hD", "k") and g[k] == 0):
            raise SizeError(k, f"{label} must be more than 0")

    def less(a: str, b: str, what: str):
        if g.get(a) and g[a] >= g[b]:
            raise SizeError(a, f"{labels[a]} must be less than {what}")

    if kind == "shaft":
        d2, l2 = g.get("d2", 0), g.get("l2", 0)
        if bool(d2) != bool(l2):
            raise SizeError("l2" if d2 else "d2", "A step needs both its diameter and its length")
        less("d2", "d", "the diameter")
        less("l2", "L", "the length")
        main = g["L"] - l2
        segs = [(0, main, g["d"] / 2, 0)] + ([(main, g["L"], d2 / 2, 0)] if d2 else [])
        return Shape(segs, None, 0)
    if kind in ("bush", "spacer"):
        length = g["L"] if kind == "bush" else g["T"]
        less("d", "D", "the outside diameter")
        return Shape([(0, length, g["D"] / 2, g["d"] / 2)], None, 0)
    if kind == "pin":
        hd, k = g.get("hD", 0), g.get("k", 0)
        if bool(hd) != bool(k):
            raise SizeError("k" if hd else "hD", "A head needs both its diameter and its length")
        if hd and hd <= g["d"]:
            raise SizeError("hD", "Head diameter must be more than the diameter")
        less("k", "L", "the length overall")
        segs = ([(0, k, hd / 2, 0)] if hd else []) + [(k, g["L"], g["d"] / 2, 0)]
        return Shape(segs, None, 0)
    # flange
    less("d", "D", "the outside diameter")
    h, hub = g.get("h", 0), g.get("H", 0)
    if bool(h) != bool(hub):
        raise SizeError("H" if h else "h", "A hub needs both its diameter and its length")
    if h and not g["d"] < h < g["D"]:
        raise SizeError("h", "Hub diameter must be between the bore and the outside diameter")
    segs = [(0, g["T"], g["D"] / 2, g["d"] / 2)] + (
        [(g["T"], g["T"] + hub, h / 2, g["d"] / 2)] if h else []
    )
    n, pcd, hole = int(g.get("n", 0)), g.get("pcd", 0), g.get("hd", 0)
    holes = None
    if n or pcd or hole:
        if not (n and pcd and hole):
            missing = next(k for k in ("n", "pcd", "hd") if not g.get(k))
            raise SizeError(missing, "Bolt holes need a count, a hole circle and a hole diameter")
        if pcd + hole > g["D"]:
            raise SizeError("pcd", "The holes run off the outside diameter")
        if pcd - hole < max(h, g["d"]):
            raise SizeError("pcd", "The holes cut into the hub or the bore")
        holes = (n, pcd, hole)
    return Shape(segs, holes, g["T"])


def stock(sh: Shape) -> tuple[float, float]:
    """Bar diameter (the next standard size up, with allowance) and length per part, mm."""
    need = sh.max_dia + STOCK_ALLOWANCE
    dia = next((b for b in BARS if b >= need), math.ceil(need / 10) * 10)
    return dia, sh.length + LENGTH_ALLOWANCE


@dataclass
class Work:
    turn_min: float  # turning and boring, whole part
    drill_min: float  # bolt holes
    removed_cm3: float


def work(sh: Shape, cls: str) -> Work:
    _, rate, vc = MATERIALS[cls]
    dia, length = stock(sh)
    stock_vol = math.pi * (dia / 2) ** 2 * length
    part_vol = sum(math.pi * (ro**2 - ri**2) * (z1 - z0) for z0, z1, ro, ri in sh.segments)
    removed = (stock_vol - part_vol) / 1000
    # finished surface: outsides, bores, and the faces between steps and at the ends
    area = sum(2 * math.pi * (ro + ri) * (z1 - z0) for z0, z1, ro, ri in sh.segments)
    radii = [0.0] + [s[2] for s in sh.segments] + [0.0]
    area += sum(math.pi * abs(a**2 - b**2) for a, b in itertools.pairwise(radii))
    turn = (removed / rate + area / (FEED * vc * 1000)) * CUT_OVERHEAD
    drill = 0.0
    if sh.holes:
        n, _, hole = sh.holes
        rpm = DRILL_SPEED * vc * 1000 / (math.pi * hole)
        drill = n * ((sh.hole_depth + 3) / (DRILL_FEED * rpm) * CUT_OVERHEAD + 0.15)
        removed += n * math.pi * (hole / 2) ** 2 * sh.hole_depth / 1000  # reported, not turned
    return Work(turn, drill, removed)


def tuning(pairs: list[tuple[float, float]]) -> float | None:
    """How much longer (or shorter) real runs took than the rules: the median ratio, held to 0.5–2.5."""
    ratios = [real / rule for real, rule in pairs if rule > 0 and real > 0]
    return min(2.5, max(0.5, median(ratios))) if ratios else None


def rule_times(kind: str, dims: dict[str, float], material: str, route: list[dict]):
    """(setup, cycle) minutes per operation of the route, from the rules alone. Also the shape."""
    sh = shape(kind, dims)
    w = work(sh, material_class(material))
    times = [
        (
            o["setup_min"],
            (w.turn_min * o["turn_pct"] + w.drill_min * o["drill_pct"]) / 100 + HANDLING_MIN,
        )
        for o in route
    ]
    return times, sh, w
