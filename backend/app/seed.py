"""Made-up sample shop for development and tests. Run: uv run python -m app.seed

Adds data only to an empty database, so it never overwrites real shop data.
"""

from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models, schemas
from .db import SessionLocal
from .services import templates

LATHE = {"make": "fanuc", "dialect": "fanuc_t"}
MILL = {"make": "fanuc", "dialect": "fanuc_m"}

MACHINES = [
    schemas.Machine(
        id="L-1",
        name="Lathe 1",
        type="lathe",
        controller={**LATHE, "model": "0i-TF"},
        envelope={"max_turn_dia": 300, "max_turn_len": 500, "bar_capacity": 52},
        spindle={"max_rpm": 4500, "power_kw": 11},
        tooling={"stations": 12},
        options=["bar_feeder"],
    ),
    schemas.Machine(
        id="L-2",
        name="Lathe 2",
        type="lathe",
        controller={**LATHE, "model": "0i-TF Plus"},
        envelope={"max_turn_dia": 300, "max_turn_len": 500, "bar_capacity": 52},
        spindle={"max_rpm": 4500, "power_kw": 11},
        tooling={"stations": 12, "live_tools": True},
        options=["bar_feeder", "c_axis"],
    ),
    schemas.Machine(
        id="L-3",
        name="Lathe 3 (small)",
        type="lathe",
        controller={**LATHE, "model": "0i-TF"},
        envelope={"max_turn_dia": 210, "max_turn_len": 300, "bar_capacity": 42},
        spindle={"max_rpm": 6000, "power_kw": 7.5},
        tooling={"stations": 8},
        options=["bar_feeder"],
    ),
    schemas.Machine(
        id="L-4",
        name="Lathe 4 (large)",
        type="lathe",
        controller={**LATHE, "model": "0i-TD"},
        envelope={"max_turn_dia": 450, "max_turn_len": 800, "bar_capacity": 65},
        spindle={"max_rpm": 3000, "power_kw": 15},
        tooling={"stations": 10},
    ),
    schemas.Machine(
        id="V-1",
        name="VMC 1",
        type="vmc",
        controller={**MILL, "model": "0i-MF"},
        envelope={"x": 850, "y": 500, "z": 510},
        spindle={"max_rpm": 10000, "power_kw": 11},
        tooling={"stations": 24},
        options=["4th_axis"],
    ),
    schemas.Machine(
        id="V-2",
        name="VMC 2",
        type="vmc",
        controller={**MILL, "model": "0i-MF"},
        envelope={"x": 600, "y": 400, "z": 450},
        spindle={"max_rpm": 8000, "power_kw": 7.5},
        tooling={"stations": 20},
    ),
]

OPERATORS = [
    schemas.OperatorFields(name="Ravi K.", shift=1, setup_types=["lathe"]),
    schemas.OperatorFields(name="Anita M.", shift=1, setup_types=["lathe", "vmc"]),
    schemas.OperatorFields(name="Imran S.", shift=1, setup_types=["vmc"]),
    schemas.OperatorFields(name="Deepak R.", shift=2, setup_types=["lathe"]),
    schemas.OperatorFields(name="Suresh P.", shift=2, setup_types=["lathe", "vmc"]),
]

CALENDAR = schemas.Calendar(
    shifts_per_day=2,
    first_shift_start="08:00",
    hours_per_shift=8,
    efficiency_pct=80,
    working_days=["mon", "tue", "wed", "thu", "fri", "sat"],
    machines_per_operator=2,
)


def _tool(id, description, kind, used_on, insert, size, quantity, location):
    return schemas.Tool(
        id=id,
        description=description,
        kind=kind,
        used_on=used_on,
        insert=insert,
        size_mm=size,
        quantity=quantity,
        location=location,
    )


TOOLS = [
    _tool("T-01", "OD roughing holder", "turning", ["lathe"], "CNMG 120408", None, 4, "A1"),
    _tool("T-02", "OD finishing holder", "turning", ["lathe"], "DNMG 150604", None, 3, "A1"),
    _tool("T-03", "Boring bar 16 mm", "boring", ["lathe"], "CCMT 09T304", 16, 2, "A2"),
    _tool("T-04", "Threading holder", "threading", ["lathe"], "16ER 1.5 ISO", 1.5, 2, "A2"),
    _tool("T-05", "Parting blade 3 mm", "parting", ["lathe"], "MGMN 300", 3, 3, "A3"),
    _tool("T-06", "Carbide drill 12 mm", "drill", ["lathe", "vmc"], "", 12, 5, "B1"),
    _tool("T-07", "Face mill 63 mm", "face_mill", ["vmc"], "APKT 1604", 63, 2, "C1"),
    _tool("T-08", "Carbide end mill 10 mm", "end_mill", ["vmc"], "", 10, 8, "C2"),
    _tool("T-09", "Tap M8", "tap", ["vmc"], "", 1.25, 6, "C3"),
]


# job no, customer, part, rev, qty, due in days from today, material, closed,
# operations as (name, machine, setup min, cycle min per part, status)
JOBS = [
    (
        "J-2401",
        "Apex Pumps",
        "Impeller shaft",
        "C",
        400,
        -2,
        "EN8 bar 40",
        False,
        [
            ("Turn OD, face, part off", "L-1", 90, 3.5, "done"),
            ("Mill keyway", "V-1", 60, 2.0, "running"),
        ],
    ),
    (
        "J-2402",
        "Kiran Hydraulics",
        "Cylinder end cap",
        "B",
        1000,
        4,
        "MS bar 65",
        False,
        [
            ("Turn, bore, thread", "L-4", 120, 2.8, "running"),
            ("Drill 4 holes PCD 48", "V-2", 45, 1.2, "waiting"),
        ],
    ),
    (
        "J-2403",
        "Northline Valves",
        "Valve spindle",
        "A",
        600,
        6,
        "SS 304 bar 25",
        False,
        [("Turn and thread M16", "L-3", 75, 2.2, "waiting")],
    ),
    (
        "J-2404",
        "Apex Pumps",
        "Coupling hub",
        "D",
        250,
        9,
        "EN8 bar 80",
        False,
        [
            ("Rough turn", "L-4", 60, 4.0, "waiting"),
            ("Finish turn, bore", "L-2", 60, 3.0, "waiting"),
            ("Broach keyway", "V-1", 40, 1.5, "waiting"),
        ],
    ),
    (
        "J-2405",
        "Sree Auto Components",
        "Gear blank",
        "B",
        1500,
        12,
        "20MnCr5 forging",
        False,
        [("Face and bore", "L-1", 45, 1.6, "waiting"), ("Turn OD", "L-2", 30, 1.1, "waiting")],
    ),
    (
        "J-2406",
        "Kiran Hydraulics",
        "Manifold block",
        "A",
        80,
        15,
        "Al 6061 plate",
        False,
        [
            ("Mill faces and ports", "V-1", 150, 18.0, "waiting"),
            ("Drill cross holes", "V-2", 90, 9.0, "waiting"),
        ],
    ),
    (
        "J-2398",
        "Northline Valves",
        "Bonnet bush",
        "C",
        300,
        -6,
        "Brass bar 32",
        True,
        [("Turn, drill, part off", "L-3", 50, 1.4, "done")],
    ),
]


# rough sizes of the sample parts (largest diameter or width, length), mm
SIZES = {
    "Impeller shaft": (38, 220),
    "Cylinder end cap": (62, 45),
    "Valve spindle": (22, 160),
    "Coupling hub": (76, 60),
    "Gear blank": (110, 32),
    "Manifold block": (80, 120),
    "Bonnet bush": (30, 42),
}

# finished jobs from past months: earlier orders of the sample parts, with what really happened.
# job no., customer, part, rev, qty, days ago, material,
# [(name, machine, setup est, cycle est, setup actual, cycle actual)]
HISTORY = [
    (
        "J-2311",
        "Sree Auto Components",
        "Gear blank",
        "A",
        1200,
        75,
        "20MnCr5 forging",
        [("Face and bore", "L-1", 45, 1.6, 55, 1.72), ("Turn OD", "L-2", 30, 1.1, 28, 1.05)],
    ),
    (
        "J-2352",
        "Sree Auto Components",
        "Gear blank",
        "B",
        1500,
        32,
        "20MnCr5 forging",
        [("Face and bore", "L-1", 45, 1.6, 41, 1.58), ("Turn OD", "L-2", 30, 1.1, 33, 1.12)],
    ),
    (
        "J-2330",
        "Kiran Hydraulics",
        "Manifold block",
        "A",
        60,
        50,
        "Al 6061 plate",
        [
            ("Mill faces and ports", "V-1", 150, 18.0, 175, 19.5),
            ("Drill cross holes", "V-2", 90, 9.0, 80, 8.6),
        ],
    ),
    (
        "J-2367",
        "Northline Valves",
        "Bonnet bush",
        "B",
        250,
        20,
        "Brass bar 32",
        [("Turn, drill, part off", "L-3", 50, 1.4, 46, 1.32)],
    ),
]

# the sample jobs that are already shipped: what each operation really took (setup, cycle), so
# none of them reads as shipped with nothing made
SHIPPED = {"J-2398": [(52, 1.45)]}

# sample jobs entered from a template, with their sizes, so the template rules have runs to be
# tuned against
TEMPLATED = {
    "J-2367": ("bush", {"D": 30, "d": 16, "L": 42}),
    "J-2398": ("bush", {"D": 30, "d": 16, "L": 42}),
}


def seed(db: Session) -> bool:
    """Fill an empty shop, and give the sample shop sample jobs. Returns False if nothing was added.

    Never touches existing data: the shop is filled only when it is empty, and jobs are added only
    while the sample shop is loaded and there are no jobs yet.
    """
    added = False
    has_shop = any(
        db.scalars(select(m).limit(1)).first()
        for m in (models.Machine, models.Operator, models.Tool, models.ShopCalendar)
    )
    if not has_shop:
        db.add_all(models.Machine(**m.model_dump()) for m in MACHINES)
        db.add_all(models.Operator(**o.model_dump()) for o in OPERATORS)
        db.add(models.ShopCalendar(id=1, **CALENDAR.model_dump()))
        db.add(models.AppFlag(key="sample_shop", value="yes"))  # the UI labels it as made up
        db.flush()
        added = True

    if (
        db.get(models.AppFlag, "sample_shop")
        and db.scalars(select(models.Tool).limit(1)).first() is None
    ):
        db.add_all(models.Tool(**t.model_dump()) for t in TOOLS)
        added = True

    if (
        db.get(models.AppFlag, "sample_shop")
        and db.scalars(select(models.Job).limit(1)).first() is None
    ):
        machines = set(db.scalars(select(models.Machine.id)))
        for rank, (no, cust, part, rev, qty, due, mat, closed, ops) in enumerate(JOBS):
            if any(op[1] not in machines for op in ops):
                continue  # the planner has renamed or removed that machine
            db.add(
                models.Job(
                    job_no=no,
                    customer=cust,
                    part=part,
                    revision=rev,
                    quantity=qty,
                    due_date=date.today() + timedelta(days=due),
                    material=mat,
                    rank=rank,
                    closed=closed,
                    sample=True,
                    operations=[
                        models.Operation(
                            seq=i, name=n, machine_id=m, setup_min=s, cycle_min=c, status=st
                        )
                        for i, (n, m, s, c, st) in enumerate(ops)
                    ],
                )
            )
            added = True
    db.flush()
    added = _sample_logs(db) or added
    added = _sample_history(db) or added
    db.commit()
    return added


def _sample_logs(db: Session) -> bool:
    """Floor history for the sample jobs already running: a setup, a past run and one under way."""
    # tied to the sample jobs (deleted with them), so it does not need the sample shop marker
    if db.scalars(select(models.TimeLog)).first():
        return False
    operators = db.scalars(select(models.Operator).where(models.Operator.active)).all()
    running = db.scalars(
        select(models.Operation)
        .join(models.Job)
        .where(models.Job.sample, ~models.Job.closed, models.Operation.status == "running")
    ).all()
    if not operators or not running:
        return False
    now = datetime.now().replace(second=0, microsecond=0)
    for i, op in enumerate(running):
        who = operators[i % len(operators)].id
        t = now - timedelta(days=1, hours=3)
        setup_end = t + timedelta(minutes=op.setup_min * 1.25)  # setups run long
        run_end = setup_end + timedelta(hours=4)
        made = int(240 / op.cycle_min * 0.85)
        db.add_all(
            [
                models.TimeLog(
                    operation=op,
                    machine_id=op.machine_id,
                    operator_id=who,
                    kind="setup",
                    start=t,
                    end=setup_end,
                    good=1,
                ),
                models.TimeLog(
                    operation=op,
                    machine_id=op.machine_id,
                    operator_id=who,
                    kind="run",
                    start=setup_end,
                    end=run_end,
                    good=made - 2,
                    scrap=2,
                    note="Insert changed at 40 parts",
                ),
                models.TimeLog(
                    operation=op,
                    machine_id=op.machine_id,
                    operator_id=who,
                    kind="run",
                    start=now - timedelta(hours=1),
                ),
            ]
        )
    return True


def _sample_history(db: Session) -> bool:
    """Past orders of the sample parts, shipped and fully logged, so Parts has history to show.

    Added once, while sample jobs are loaded; also gives the sample jobs their rough sizes.
    """
    if db.get(models.AppFlag, "sample_history"):
        return False
    samples = db.scalars(select(models.Job).where(models.Job.sample)).all()
    operators = db.scalars(select(models.Operator).where(models.Operator.active)).all()
    if not samples or not operators:
        return False
    for job in samples:
        if job.dia_mm is None and job.part in SIZES:
            job.dia_mm, job.length_mm = SIZES[job.part]
    _log_shipped(samples, operators)
    machines = set(db.scalars(select(models.Machine.id)))
    taken = set(db.scalars(select(models.Job.job_no)))
    for n, (no, cust, part, rev, qty, ago, mat, ops) in enumerate(HISTORY):
        if no in taken or any(op[1] not in machines for op in ops):
            continue
        dia, length = SIZES[part]
        job = models.Job(
            job_no=no,
            customer=cust,
            part=part,
            revision=rev,
            quantity=qty,
            due_date=date.today() - timedelta(days=ago),
            material=mat,
            dia_mm=dia,
            length_mm=length,
            rank=10_000 + n,  # closed jobs sit after the open ones
            closed=True,
            sample=True,
        )
        t = _week_before(job.due_date)
        for i, (name, m, s, c, s_real, c_real) in enumerate(ops):
            op = models.Operation(
                seq=i, name=name, machine_id=m, setup_min=s, cycle_min=c, status="done"
            )
            job.operations.append(op)
            t = _log_op(op, qty, operators[(n + i) % len(operators)].id, t, s_real, c_real)
        db.add(job)
    db.flush()
    _sample_templates(db)
    db.add(models.AppFlag(key="sample_history", value="yes"))
    return True


def _week_before(due: date) -> datetime:
    return datetime.combine(due - timedelta(days=7), datetime.min.time()).replace(hour=8)


def _log_op(op: models.Operation, qty: int, who: int, t: datetime, setup: float, cycle: float):
    """A setup, then one run of the whole quantity with 1% scrap, from t. Returns when it ended."""
    scrap = max(1, qty // 100)
    setup_end = t + timedelta(minutes=setup)
    run_end = setup_end + timedelta(minutes=cycle * (qty + scrap))
    m = op.machine_id
    op.logs = [
        models.TimeLog(machine_id=m, operator_id=who, kind="setup", start=t, end=setup_end),
        models.TimeLog(
            machine_id=m,
            operator_id=who,
            kind="run",
            start=setup_end,
            end=run_end,
            good=qty,
            scrap=scrap,
        ),
    ]
    return run_end


def _sample_templates(db: Session) -> None:
    """Mark the TEMPLATED sample jobs as made from a template, with the times its rules give."""
    for job in db.scalars(select(models.Job).where(models.Job.sample)):
        if job.job_no not in TEMPLATED or job.template is not None:
            continue
        kind, dims = TEMPLATED[job.job_no]
        times, _, _ = templates.rule_times(kind, dims, job.material, templates.ROUTES[kind])
        if len(times) != len(job.operations):  # one operation did the whole route
            times = [(times[0][0], sum(c for _, c in times))]
        rule = [{"setup_min": s, "cycle_min": round(c, 2)} for s, c in times]
        job.template = {"kind": kind, "dims": dims, "rule": rule}


def _log_shipped(samples: list[models.Job], operators: list[models.Operator]) -> None:
    """Give the shipped sample jobs the floor log they would have had."""
    for job in samples:
        times = SHIPPED.get(job.job_no)
        if job.closed and times and not any(op.logs for op in job.operations):
            t = _week_before(job.due_date)
            for i, (op, (setup, cycle)) in enumerate(zip(job.operations, times, strict=False)):
                t = _log_op(op, job.quantity, operators[i % len(operators)].id, t, setup, cycle)


if __name__ == "__main__":
    with SessionLocal() as db:
        print("Sample data added." if seed(db) else "Database already has its data; nothing added.")
