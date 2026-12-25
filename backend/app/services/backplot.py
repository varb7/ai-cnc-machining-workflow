"""Lathe backplot: a Fanuc lathe program in; the tool path, cycle time and warnings out.

Plain code, no AI: the same program on the same machine always gives the same answer (PLANNING R2, R7).
Three layers:
  read_program  text -> blocks; a line it cannot read becomes a Problem, never a crash
  Simulator     blocks -> moves, through a machine state that carries from line to line as on the control
  time / check  each move timed from feed, spindle speed and rapid rate, and tested against the machine

Coordinates as the program writes them: X is a diameter, Z runs along the axis. Units are mm and seconds;
inch programs (G20) are converted. A move keeps the program line it came from, so the screen and the
warnings can point at it.
"""

from __future__ import annotations

import itertools
import math
import re
from dataclasses import dataclass, field

MAX_POINTS = 400_000  # a path longer than this is a runaway loop, not a part
STEP_MM = 0.5  # G96 cuts are timed in pieces this long, each at the speed of its own diameter
MAX_PIECES = 2000  # and in no more than this many: a mistyped length must not hang the backplot
MAX_PASSES = 2000  # a cycle that asks for more passes than this has a wrong depth or step


@dataclass
class Machine:
    """What the backplot needs from a machine record."""

    id: str
    max_rpm: float
    rapid_mm_min: float = 20000
    tool_change_s: float = 1.5
    max_dia: float | None = None
    max_len: float | None = None
    calculator_input: bool = (
        True  # X50 means 50 mm; off: 0.050 mm, as a Fanuc set to standard input
    )
    home: tuple[float, float] = (300.0, 150.0)  # X (diameter), Z where the turret parks


@dataclass
class Problem:
    line: int  # 0: the whole program
    level: str  # error (the result is incomplete) | warning (it runs, but check it) | note
    text: str


@dataclass
class Block:
    line: int
    n: int | None
    g: list[float]
    m: list[int]  # a line may carry several, e.g. M3 M8
    words: dict[str, float]  # every other letter; the last one wins
    whole: set[str]  # letters written without a decimal point, e.g. "X50"


@dataclass
class Move:
    kind: str  # rapid | cut | thread
    line: int
    tool: int
    pts: list[tuple[float, float]]  # (X diameter, Z), first point is where the move starts
    seconds: float = 0.0
    pitch: float | None = None  # a thread's lead in mm, for drawing it


@dataclass
class Result:
    moves: list[Move]
    problems: list[Problem]
    complete: bool
    total_s: float
    cut_s: float
    rapid_s: float
    other_s: float  # tool changes and dwells
    tools: list[dict]
    lines: int


# ---------------------------------------------------------------------------------------------
# read


WORD = re.compile(r"([A-Z])([+-]?(?:\d+\.?\d*|\.\d+))")
LETTERS = set("ABCDEFGHIJKLMNPQRSTUVWXYZ")  # O only starts a line (program number)
AXIS = set("XZUWIKRC")  # lengths: these follow the decimal-point setting and inch/mm


def read_program(text: str) -> tuple[list[Block], list[Problem]]:
    blocks: list[Block] = []
    problems: list[Problem] = []
    # a byte-order mark from a Windows editor is not part of the program
    for i, raw in enumerate(text.removeprefix("\ufeff").splitlines(), 1):
        s = re.sub(r"\([^)]*\)?", "", raw.upper())  # comments, also one left open at the line end
        s = s.split(";")[0].replace(" ", "").replace("\t", "")
        s = s.removeprefix("/")  # block delete: drawn as if the switch is off
        if not s or s.startswith("%") or re.fullmatch(r"[O:]\d+", s):
            continue
        if "#" in s or "[" in s:
            problems.append(
                Problem(
                    i, "error", "uses macro variables (#), which the backplot does not run; skipped"
                )
            )
            continue
        g: list[float] = []
        ms: list[int] = []
        words: dict[str, float] = {}
        whole: set[str] = set()
        n = None
        pos = last = 0
        bad = ""
        while pos < len(s):
            m = WORD.match(s, pos)
            if not m or m.group(1) not in LETTERS:
                # show the word before it too: "X4O.5" reads better than "O.5"
                bad = s[last : (m.end() if m else pos + 1)]
                break
            letter, num = m.group(1), m.group(2)
            if letter == "N":
                n = int(float(num))
            elif letter == "G":
                g.append(float(num))
            elif letter == "M":
                ms.append(int(float(num)))
            else:
                words[letter] = float(num)
                if "." in num:
                    whole.discard(letter)
                else:
                    whole.add(letter)
            last, pos = pos, m.end()
        if bad:
            problems.append(Problem(i, "error", f"cannot read “{bad}”; the line was skipped"))
            continue
        blocks.append(Block(i, n, g, ms, words, whole))
    return blocks, problems


# ---------------------------------------------------------------------------------------------
# simulate

MOTION = {0, 1, 2, 3, 32, 90, 92, 94}  # modal: stays on until another of these
SETTINGS = {18, 20, 21, 40, 41, 42, 54, 55, 56, 57, 58, 59, 80, 96, 97, 98, 99}
CYCLES = {70, 71, 72, 74, 75, 76}
OTHER = {4, 28, 30, 50}


@dataclass
class State:
    x: float
    z: float
    motion: int = 0
    feed: float = 0.0
    per_rev: bool = True  # G99, the lathe's usual feed: mm per turn
    css: bool = False  # G96: S is cutting speed in m/min, not rpm
    s: float = 0.0
    cap: float | None = None  # G50 S: top speed under G96
    on: bool = False
    tool: int = 0
    inch: bool = False
    cycle: dict = field(default_factory=dict)  # first-block values of G71/G72/G74/G75/G76
    box: tuple[float, float] | None = None  # G90/G92/G94's last X, Z: kept for the passes after it


class Stop(Exception):
    """The program can not go on from here (end of program, or a fault that loses the tool)."""


class Simulator:
    def __init__(self, blocks: list[Block], machine: Machine, problems: list[Problem]):
        self.blocks = blocks
        self.m = machine
        self.problems = problems
        self.st = State(*machine.home)
        self.moves: list[Move] = []
        self.points = 0
        self.other_s = 0.0
        self.tool_s: dict[int, dict] = {}
        self.by_n: dict[int, list[int]] = {}  # programs often reuse N10, N20 for each tool
        for i, b in enumerate(blocks):
            if b.n is not None:
                self.by_n.setdefault(b.n, []).append(i)
        self.shapes: dict[tuple[int, int], tuple[int, int]] = {}  # P, Q -> the shape last roughed
        self.finishing = False  # inside G70, which runs the shape's own lines
        self.said: set[tuple[int, str]] = set()

    # ---- problems ----
    def say(self, line: int, level: str, text: str):
        if (line, text) not in self.said:
            self.said.add((line, text))
            self.problems.append(Problem(line, level, text))

    # ---- numbers ----
    def val(self, b: Block, letter: str) -> float | None:
        """A word's value in mm: the decimal-point setting and inch programs applied."""
        if letter not in b.words:
            return None
        v = b.words[letter]
        if letter in AXIS and letter in b.whole and not self.m.calculator_input:
            v *= 0.0001 if self.st.inch else 0.001
        if self.st.inch and letter in AXIS:
            v *= 25.4
        return v

    def small(self, v: float) -> float:
        """A count of the control's smallest step (0.001 mm, or 0.0001 inch) in mm."""
        return v * (0.00254 if self.st.inch else 0.001)

    def whole_pq(self, b: Block) -> bool:
        """P and Q of G74, G75 and G76 count smallest steps; a Fanuc refuses a decimal point there."""
        bad = [k for k in "PQ" if k in b.words and k not in b.whole]
        if bad:
            self.say(
                b.line,
                "error",
                f"{' and '.join(bad)} must have no decimal point here (they count thousandths of "
                "a mm, or ten-thousandths of an inch); the cycle was skipped",
            )
        return not bad

    def target(self, b: Block) -> tuple[float, float]:
        x, z = self.st.x, self.st.z
        if (v := self.val(b, "X")) is not None:
            x = v
        elif (v := self.val(b, "U")) is not None:
            x += v
        if (v := self.val(b, "Z")) is not None:
            z = v
        elif (v := self.val(b, "W")) is not None:
            z += v
        return x, z

    # ---- speeds ----
    def rpm(self, dia: float, line: int) -> float:
        if not self.st.css:
            return self.st.s
        n = 1000 * self.st.s / (math.pi * max(abs(dia), 0.01))
        top = min(self.st.cap or math.inf, self.m.max_rpm)
        if n > self.m.max_rpm and self.st.cap is None:
            self.say(
                line,
                "warning",
                f"G96 with no G50 speed limit: near the centre the spindle runs up to "
                f"{self.m.id}'s top speed, {self.m.max_rpm:,.0f} rpm",
            )
        return min(n, top)

    def cut_seconds(self, pts: list[tuple[float, float]], line: int) -> float:
        st = self.st
        if st.feed <= 0:
            self.say(line, "error", "cuts with no feed (F) set; this move is not timed")
            return 0.0
        total = 0.0
        for (x0, z0), (x1, z1) in itertools.pairwise(pts):
            length = math.hypot((x1 - x0) / 2, z1 - z0)
            if not length:
                continue
            if not st.per_rev:
                total += length / st.feed * 60
                continue
            if not st.on:
                self.say(line, "error", "cuts with the spindle stopped (no M3 or M4 before it)")
                return 0.0
            # under G96 the speed changes only with the diameter: a straight diameter is one piece
            pieces = 1
            if st.css and x0 != x1:
                pieces = min(MAX_PIECES, math.ceil(length / STEP_MM))
            for k in range(pieces):
                mid = x0 + (x1 - x0) * (k + 0.5) / pieces
                n = self.rpm(mid, line)
                if n <= 0:
                    self.say(
                        line, "error", "cuts with no spindle speed (S) set; this move is not timed"
                    )
                    return 0.0
                total += length / pieces / (st.feed * n) * 60
        return total

    def rapid_seconds(self, a: tuple[float, float], b: tuple[float, float]) -> float:
        # each axis at its own rapid rate, as Fanuc rapids do: the longer axis sets the time
        return max(abs(b[0] - a[0]) / 2, abs(b[1] - a[1])) / self.m.rapid_mm_min * 60

    # ---- moves ----
    def add(self, kind: str, line: int, pts: list[tuple[float, float]]):
        if len(pts) < 2 or pts[0] == pts[-1] and len(pts) == 2:
            self.st.x, self.st.z = pts[-1]
            return
        self.points += len(pts)
        if self.points > MAX_POINTS:
            self.say(line, "error", "the path is too long to draw; it stops here")
            raise Stop
        secs = (
            self.rapid_seconds(pts[0], pts[-1]) if kind == "rapid" else self.cut_seconds(pts, line)
        )
        if kind != "rapid":
            self.check(pts, line)
        pitch = self.st.feed if kind == "thread" and self.st.per_rev and self.st.feed > 0 else None
        self.moves.append(Move(kind, line, self.st.tool, pts, secs, pitch))
        t = self.tool_s.setdefault(
            self.st.tool, {"tool": self.st.tool, "cut_s": 0.0, "rapid_s": 0.0}
        )
        t["rapid_s" if kind == "rapid" else "cut_s"] += secs
        self.st.x, self.st.z = pts[-1]

    def line_to(self, kind: str, line: int, x: float, z: float):
        self.add(kind, line, [(self.st.x, self.st.z), (x, z)])

    def check(self, pts: list[tuple[float, float]], line: int):
        m, st = self.m, self.st
        if not st.css and st.s > m.max_rpm:
            self.say(
                line, "warning", f"asks {st.s:,.0f} rpm; {m.id} tops out at {m.max_rpm:,.0f} rpm"
            )
        if m.max_dia and (big := max(abs(x) for x, _ in pts)) > m.max_dia + 1e-6:
            self.say(
                line,
                "warning",
                f"cuts at Ø{big:g}, beyond {m.id}'s largest turning diameter, Ø{m.max_dia:g}",
            )
        if m.max_len and (far := min(z for _, z in pts)) < -m.max_len - 1e-6:
            self.say(
                line,
                "warning",
                f"cuts at Z{far:g}, beyond {m.id}'s turning length of {m.max_len:g} mm",
            )

    # ---- arcs ----
    def arc(self, b: Block, cw: bool, start: tuple[float, float], end: tuple[float, float]):
        """Points of a G2/G3 arc in the program's (X diameter, Z) terms; None when it cannot be drawn."""
        (x0, z0), (x1, z1) = start, end
        p0, p1 = (
            (z0, x0 / 2),
            (z1, x1 / 2),
        )  # (u, v): Z across, radius up; G3 turns counter-clockwise here
        if (r := self.val(b, "R")) is not None:
            chord = math.dist(p0, p1)
            if chord == 0:
                self.say(
                    b.line, "error", "an arc given by R needs an end point away from its start"
                )
                return None
            if abs(r) < chord / 2 - 1e-3:
                self.say(
                    b.line,
                    "error",
                    f"arc radius R{abs(r):g} is too small to reach the end point "
                    f"({chord / 2:.3f} at least); drawn as a straight line",
                )
                return None
            h = math.sqrt(max(r * r - chord * chord / 4, 0))
            mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
            dx, dy = (p1[0] - p0[0]) / chord, (p1[1] - p0[1]) / chord
            side = (
                -1 if cw else 1
            )  # short arc: centre to the left of the chord when turning counter-clockwise
            if r < 0:
                side = -side
            c = (mx - dy * h * side, my + dx * h * side)
        else:
            i, k = self.val(b, "I") or 0.0, self.val(b, "K") or 0.0
            c = (p0[0] + k, p0[1] + i)
            r0, r1 = math.dist(c, p0), math.dist(c, p1)
            if abs(r0 - r1) > 0.01:
                self.say(
                    b.line,
                    "error",
                    f"arc end point is not on its circle (radius {r0:.3f} at the start, "
                    f"{r1:.3f} at the end); drawn as a straight line",
                )
                return None
        rad = math.dist(c, p0)
        a0 = math.atan2(p0[1] - c[1], p0[0] - c[0])
        a1 = math.atan2(p1[1] - c[1], p1[0] - c[0])
        sweep = a1 - a0
        if cw:
            sweep = sweep if sweep < 0 else sweep - math.tau
        else:
            sweep = sweep if sweep > 0 else sweep + math.tau
        if abs(sweep) < 1e-9:
            sweep = -math.tau if cw else math.tau  # a full circle
        n = max(2, math.ceil(abs(sweep) / math.radians(3)), math.ceil(abs(sweep) * rad / STEP_MM))
        n = min(n, MAX_PIECES)
        pts = [
            (
                2 * (c[1] + rad * math.sin(a0 + sweep * j / n)),
                c[0] + rad * math.cos(a0 + sweep * j / n),
            )
            for j in range(n + 1)
        ]
        pts[0], pts[-1] = start, end
        return pts

    # ---- one block ----
    def run(self, lo: int = 0, hi: int | None = None):
        """Runs blocks[lo:hi]; returns where the program goes next (past a cycle's contour)."""
        pc, hi = lo, len(self.blocks) if hi is None else hi
        while pc < hi:
            self.pc = pc
            nxt = self.block(self.blocks[pc])
            pc = nxt if nxt is not None else pc + 1

    def block(self, b: Block) -> int | None:
        st = self.st
        gs = [int(g) if g == int(g) else g for g in b.g]
        for g in gs:
            if g not in MOTION | SETTINGS | CYCLES | OTHER:
                self.say(
                    b.line, "error", f"G{g} is not a code the backplot knows; the line was skipped"
                )
                return None
        for g in gs:
            if g in (20, 21):
                st.inch = g == 20
            elif g in (96, 97):
                if g == 97 and st.css and "S" not in b.words:
                    # the spindle holds the speed it had, not the G96 surface speed read as rpm
                    held = 1000 * st.s / (math.pi * max(abs(st.x), 0.01))
                    st.s = min(held, st.cap or math.inf, self.m.max_rpm)
                st.css = g == 96
            elif g in (98, 99):
                st.per_rev = g == 99
            elif g in (41, 42):
                self.say(
                    0,
                    "note",
                    "Tool nose radius compensation (G41/G42) is not applied: "
                    "the path is drawn on the programmed points.",
                )
        # G50 is two codes in one: with S a speed limit, with X/Z it sets where the tool is now
        if 50 in gs:
            if "S" in b.words:
                st.cap = b.words["S"]
                if st.cap > self.m.max_rpm:
                    self.say(
                        b.line,
                        "warning",
                        f"limits the spindle to {st.cap:,.0f} rpm, but {self.m.id} tops out at "
                        f"{self.m.max_rpm:,.0f} rpm",
                    )
            if any(k in b.words for k in "XZUW"):
                st.x, st.z = self.target(b)
            # older programs put the tool and spindle start on the same line
            if "T" in b.words:
                self.tool(b)
            if 3 in b.m or 4 in b.m:
                st.on = True
            return None
        if "F" in b.words:
            st.feed = b.words["F"] * (25.4 if st.inch else 1)
        if "S" in b.words:
            st.s = b.words["S"] * (0.3048 if st.inch and st.css else 1)
        ms = b.m
        if "T" in b.words:
            self.tool(b)
        if 3 in ms or 4 in ms:
            st.on = True
        if 0 in ms or 1 in ms:
            self.say(
                b.line,
                "note",
                f"program stop (M0{0 if 0 in ms else 1}): the time does not include the wait",
            )
        if 98 in ms:
            self.say(
                b.line,
                "error",
                "calls a subprogram (M98) that is not in this program; its time is missing",
            )
        if 4 in gs:
            secs = b.words.get("X", b.words.get("U", b.words.get("P", 0) / 1000))
            self.other_s += secs
            return None
        if 28 in gs or 30 in gs:
            x = self.m.home[0] if any(k in b.words for k in "XU") else st.x
            z = self.m.home[1] if any(k in b.words for k in "ZW") else st.z
            self.line_to("rapid", b.line, x, z)
            return None
        for g in gs:
            if g in CYCLES:
                return self.cycle(g, b)
        for g in gs:
            if g in MOTION:
                if g != st.motion:
                    st.box = None
                st.motion = g
        if any(k in b.words for k in "XZUW"):
            self.motion(b)
        if 5 in ms:
            st.on = False
        if 30 in ms or 2 in ms or 99 in ms:
            raise Stop
        return None

    def tool(self, b: Block):
        raw = b.words["T"]
        digits = len(str(int(raw)))
        # T0101: tool 1, offset 1; older two-digit T11 likewise
        number = int(raw) // 100 if digits >= 3 else int(raw) // 10 if digits == 2 else int(raw)
        if number and number != self.st.tool:
            if self.st.tool:
                self.other_s += self.m.tool_change_s
            self.st.tool = number

    def corner(self, b: Block):
        """Words on a G1 that bend the path in ways the backplot does not draw: said, not ignored."""
        if "A" in b.words:
            self.say(
                b.line,
                "error",
                "gives a line by its angle (A), which the backplot does not work out; "
                "its end point is wrong",
            )
        if "R" in b.words or "C" in b.words:
            what = "corner radius (R)" if "R" in b.words else "chamfer or C-axis turn (C)"
            self.say(b.line, "warning", f"the {what} on this G1 is not drawn or timed")

    def motion(self, b: Block):
        st, g = self.st, self.st.motion
        x, z = self.target(b)
        if g == 1:
            self.corner(b)
        if g in (90, 92, 94):
            # each later line gives only what changes ("X18.7"); the other word is still in force
            if st.box:
                x = x if "X" in b.words or "U" in b.words else st.box[0]
                z = z if "Z" in b.words or "W" in b.words else st.box[1]
            st.box = (x, z)
        if g == 0:
            self.line_to("rapid", b.line, x, z)
        elif g == 1:
            self.line_to("cut", b.line, x, z)
        elif g in (2, 3):
            pts = self.arc(b, g == 2, (st.x, st.z), (x, z))
            self.add("cut", b.line, pts or [(st.x, st.z), (x, z)])
        elif g == 32:
            self.line_to("thread", b.line, x, z)
        elif g in (90, 92):  # turning / threading box: in X, along Z, out, back
            x0, z0 = st.x, st.z
            if "R" in b.words:
                self.say(b.line, "note", "the taper (R) of this G90/G92 box is drawn straight")
            self.line_to("rapid", b.line, x, z0)
            self.line_to("thread" if g == 92 else "cut", b.line, x, z)
            self.line_to("rapid" if g == 92 else "cut", b.line, x0, z)
            self.line_to("rapid", b.line, x0, z0)
        elif g == 94:  # facing box: in Z, across X, out, back
            x0, z0 = st.x, st.z
            self.line_to("rapid", b.line, x0, z)
            self.line_to("cut", b.line, x, z)
            self.line_to("cut", b.line, x, z0)
            self.line_to("rapid", b.line, x0, z0)

    # ---- canned cycles ----
    def contour(self, b: Block) -> tuple[list[tuple[float, float]], int, int, bool] | None:
        """The finished shape between P and Q, traced from where the cycle starts, without moving."""
        p, q = b.words.get("P"), b.words.get("Q")
        if p is None or q is None:
            self.say(b.line, "error", "needs P and Q: the first and last line of the shape")
            return None
        p, q = int(p), int(q)
        missing = [f"N{v}" for v in (p, q) if v not in self.by_n]
        if missing:
            self.say(
                b.line,
                "error",
                f"refers to {' and '.join(missing)}, which is not in the program; "
                "the cycle was skipped",
            )
            return None
        found = self.find_shape(b, p, q)
        if found is None:
            self.say(b.line, "error", "its Q line comes before its P line; the cycle was skipped")
            return None
        lo, hi = found
        saved = (self.st.x, self.st.z, self.st.motion, self.st.feed)
        pts = [(self.st.x, self.st.z)]
        first_rapid = True
        for k, cb in enumerate(self.blocks[lo : hi + 1]):
            for g in cb.g:
                if int(g) in (0, 1, 2, 3):
                    self.st.motion = int(g)
            if k == 0:
                first_rapid = self.st.motion == 0
            if not any(w in cb.words for w in "XZUW"):
                continue
            if self.st.motion == 1:
                self.corner(cb)
            x, z = self.target(cb)
            if self.st.motion in (2, 3):
                arc = self.arc(cb, self.st.motion == 2, (self.st.x, self.st.z), (x, z))
                pts += (arc or [(self.st.x, self.st.z), (x, z)])[1:]
            else:
                pts.append((x, z))
            self.st.x, self.st.z = x, z
        self.st.x, self.st.z, self.st.motion, self.st.feed = saved
        if len(pts) < 2:
            self.say(
                b.line, "error", f"finds no moves between N{p} and N{q}; the cycle was skipped"
            )
            return None
        return pts, lo, hi, first_rapid

    def find_shape(self, b: Block, p: int, q: int) -> tuple[int, int] | None:
        """The blocks P and Q name. When a number is used more than once: the shape just roughed
        for G70, else the next one after the cycle, else the nearest before it."""
        if 70 in b.g and (p, q) in self.shapes:
            return self.shapes[p, q]
        starts = self.by_n[p]
        lo = next((i for i in starts if i > self.pc), starts[-1])
        hi = next((i for i in self.by_n[q] if i >= lo), None)
        if hi is None:
            return None
        self.shapes[p, q] = (lo, hi)
        if lo != self.pc + 1 and len(starts) > 1:
            self.say(
                b.line,
                "warning",
                f"N{p} is in the program {len(starts)} times; the one on line "
                f"{self.blocks[lo].line} was used",
            )
        return lo, hi

    def cycle(self, g: int, b: Block) -> int | None:
        st = self.st
        if self.finishing:
            self.say(b.line, "error", f"G{g} inside the shape of a G70; it was skipped")
            return None
        first = not ("P" in b.words and "Q" in b.words) if g in (71, 72) else None
        if g in (71, 72) and first:
            # G71 U(depth) R(retract): the second block, with P and Q, runs it
            depth = self.val(b, "U" if g == 71 else "W")
            st.cycle[g] = (depth, self.val(b, "R") or 0.5)
            return None
        if g == 70:
            return self.g70(b)
        if g in (71, 72):
            return self.rough(g, b)
        if g in (74, 75):
            return self.peck(g, b)
        return self.g76(b)

    def g70(self, b: Block) -> None:
        traced = self.contour(b)
        if not traced:
            return
        _, lo, hi, _ = traced
        x0, z0 = self.st.x, self.st.z
        self.finishing = True
        try:
            self.run(lo, hi + 1)
        finally:
            self.finishing = False
        self.line_to("rapid", b.line, x0, z0)

    def rough(self, g: int, b: Block) -> int | None:
        """G71 (along Z, stepping in X) and G72 (across X, stepping in Z), type I: one-way shapes."""
        st = self.st
        traced = self.contour(b)
        depth, retract = st.cycle.get(g, (None, 0.5))
        if "D" in b.words:  # the older one-block form: D in thousandths unless written with a point
            d = b.words["D"]
            depth = self.small(d) if "D" in b.whole else d * (25.4 if st.inch else 1)
        if traced is None:
            return None
        pts, lo, hi, rapid_in = traced
        if not depth or depth <= 0:
            self.say(
                b.line,
                "error",
                f"G{g} has no depth of cut (the U of the block before, or D); skipped",
            )
            return self.after(lo, hi)
        if "F" in b.words:
            st.feed = b.words["F"] * (25.4 if st.inch else 1)
        du, dw = self.val(b, "U") or 0.0, self.val(b, "W") or 0.0
        x0, z0 = st.x, st.z

        # work in (step, along): G71 steps in radius and cuts along Z; G72 the other way round
        def to(x: float, z: float) -> tuple[float, float]:
            return (x / 2, z) if g == 71 else (z, x / 2)

        def back(s: float, a: float) -> tuple[float, float]:
            return (2 * s, a) if g == 71 else (2 * a, s)

        shape = [to(x + du, z + dw) for x, z in pts[1:]]
        s0, a0 = to(x0, z0)
        steps = [s for s, _ in shape]
        down = steps[0] < s0  # OD (G71) or from the right (G72): passes step toward smaller values
        sign = -1 if down else 1
        far = min(steps) if down else max(steps)
        seq = [s for s, _ in shape]
        if any(sign * (b2 - b1) > 1e-9 for b1, b2 in itertools.pairwise(seq)):
            self.say(
                b.line,
                "warning",
                f"the G{g} shape turns back on itself (a pocket); type I roughing "
                "skips pockets, so the path and time there are approximate",
            )
        k = 0
        while True:
            k += 1
            level = s0 + sign * depth * k
            if sign * (level - far) >= -1e-9:
                break
            end = shape[-1][1]
            for (sa, aa), (sb, ab) in itertools.pairwise(shape):
                if (sa - level) * (sb - level) <= 0 and sa != sb:
                    end = aa + (ab - aa) * (level - sa) / (sb - sa)
                    break
            along = 1 if end > a0 else -1
            self.line_to("rapid" if rapid_in else "cut", b.line, *back(level, a0))
            self.line_to("cut", b.line, *back(level, end))
            self.line_to("cut", b.line, *back(level - sign * retract, end - along * retract))
            self.line_to("rapid", b.line, *back(level - sign * retract, a0))
        # the last pass follows the shape, left with the finishing allowance on
        self.line_to("rapid" if rapid_in else "cut", b.line, *back(*shape[0]))
        self.add("cut", b.line, [(st.x, st.z)] + [back(s, a) for s, a in shape[1:]])
        self.line_to("rapid", b.line, x0, z0)
        return self.after(lo, hi)

    def after(self, lo: int, hi: int) -> int | None:
        """The control skips a cycle's shape when it follows the cycle; elsewhere it is left alone."""
        return hi + 1 if lo == self.pc + 1 else None

    def peck(self, g: int, b: Block) -> int | None:
        """G75 grooves, pecking in X and stepping along Z; G74 pecks in Z, stepping across X."""
        st = self.st
        if not any(k in b.words for k in "XZUW"):
            st.cycle[g] = self.val(b, "R") or 0.5
            return None
        if not self.whole_pq(b):
            return None
        retract = st.cycle.get(g, 0.5)
        if "F" in b.words:
            st.feed = b.words["F"] * (25.4 if st.inch else 1)
        x0, z0 = st.x, st.z
        x1, z1 = self.target(b)
        # P (X, a radius) and Q (Z) count the control's smallest step
        p, q = self.small(b.words.get("P", 0)), self.small(b.words.get("Q", 0))
        if g == 75:
            axis, peck, across, first, last, bottom, back = 0, 2 * p, q, z0, z1, x1, 2 * retract
        else:
            axis, peck, across, first, last, bottom, back = 1, q, 2 * p, x0, x1, z1, retract
        if across > 0 and abs(last - first) / across > MAX_PASSES:
            self.say(
                b.line, "error", f"G{g} steps over by only {across:g} mm; the cycle was skipped"
            )
            return None
        spots = [first]
        if last != first:
            d = 1 if last > first else -1
            while across > 0 and d * (last - spots[-1]) > across + 1e-9:
                spots.append(spots[-1] + d * across)
            spots.append(last)
        for spot in spots:
            at = (x0, spot) if g == 75 else (spot, z0)
            self.line_to("rapid", b.line, *at)
            self.plunge(b.line, axis, bottom, peck, back)
            self.line_to("rapid", b.line, *at)
        self.line_to("rapid", b.line, x0, z0)
        return None

    def plunge(self, line: int, axis: int, end: float, step: float, retract: float):
        here = (self.st.x, self.st.z)[axis]
        d = 1 if end > here else -1
        while True:
            nxt = end if step <= 0 or abs(end - here) <= step + 1e-9 else here + d * step
            pt = [self.st.x, self.st.z]
            pt[axis] = nxt
            self.line_to("cut", line, *pt)
            if nxt == end:
                return
            pt[axis] = nxt - d * retract
            self.line_to("rapid", line, *pt)
            pt[axis] = nxt
            self.line_to("rapid", line, *pt)
            here = nxt

    def g76(self, b: Block) -> int | None:
        """G76 threading: passes of equal chip area, deeper each time, then the finishing passes."""
        st = self.st
        if not self.whole_pq(b):
            return None
        if not any(k in b.words for k in "XZUW"):
            p = int(b.words.get("P", 10000))  # mm rr aa: finishing passes, chamfer, angle
            st.cycle[76] = (
                max(1, p // 10000),
                self.small(b.words.get("Q", 0)),
                self.val(b, "R") or 0.0,
            )
            return None
        passes_fin, min_cut, _allow = st.cycle.get(76, (1, 0.0, 0.0))
        if "F" in b.words:
            st.feed = b.words["F"] * (25.4 if st.inch else 1)
        height, first = self.small(b.words.get("P", 0)), self.small(b.words.get("Q", 0))
        x0, z0 = st.x, st.z
        x1, z1 = self.target(b)
        if height <= 0 or first <= 0:
            self.say(
                b.line, "error", "G76 needs the thread height (P) and the first depth (Q); skipped"
            )
            return None
        out = 1 if x0 > x1 else -1  # outside thread: the start is above the root
        depths, n = [], 1
        while True:
            d = first * math.sqrt(n)
            if depths and d - depths[-1] < min_cut:
                d = depths[-1] + min_cut
            if d >= height - 1e-9:
                break
            depths.append(d)
            n += 1
            if n > MAX_PASSES:
                self.say(
                    b.line,
                    "error",
                    f"G76's first depth (Q) of {first:g} mm asks for thousands of passes; skipped",
                )
                return None
        depths += [height] * (1 + passes_fin)
        for d in depths:
            x = x1 + out * 2 * (height - d)
            self.line_to("rapid", b.line, x, z0)
            self.line_to("thread", b.line, x, z1)
            self.line_to("rapid", b.line, x0, z1)
            self.line_to("rapid", b.line, x0, z0)
        return None


# ---------------------------------------------------------------------------------------------


def backplot(text: str, machine: Machine) -> Result:
    blocks, problems = read_program(text)
    sim = Simulator(blocks, machine, problems)
    try:
        sim.run()
    except Stop:
        pass
    if machine.calculator_input:
        loose = sorted(
            {b.line for b in blocks if b.whole & AXIS and any(b.words[k] for k in b.whole & AXIS)}
        )
        if loose:
            shown = ", ".join(map(str, loose[:6])) + (" …" if len(loose) > 6 else "")
            problems.append(
                Problem(
                    0,
                    "note",
                    f"Some lengths have no decimal point (lines {shown}). They are "
                    "read as mm; a Fanuc set to standard input reads X50 as 0.050 mm. Check "
                    "parameter 3401 bit 0 with the programmer.",
                )
            )
    if not sim.moves:
        problems.append(Problem(0, "error", "nothing in the program moves the tool"))
    elif sim.moves[0].pts[0] == machine.home:
        hx, hz = machine.home
        problems.append(
            Problem(
                0,
                "note",
                f"The first move starts where the turret is assumed to park, X{hx:g} "
                f"Z{hz:g}; G28 returns there too.",
            )
        )
    cut = sum(m.seconds for m in sim.moves if m.kind != "rapid")
    rapid = sum(m.seconds for m in sim.moves if m.kind == "rapid")
    problems.sort(key=lambda p: (p.line == 0 and p.level == "note", p.line))
    return Result(
        moves=sim.moves,
        problems=problems,
        complete=not any(p.level == "error" for p in problems),
        total_s=cut + rapid + sim.other_s,
        cut_s=cut,
        rapid_s=rapid,
        other_s=sim.other_s,
        tools=sorted(sim.tool_s.values(), key=lambda t: t["tool"]),
        lines=len(text.splitlines()),
    )
