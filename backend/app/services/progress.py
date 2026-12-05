"""What the floor log says about an operation: parts made, time really spent, and what is left.

Pure code like the scheduler: it reads the operation's time logs, the caller passes "now".
"""

from dataclasses import dataclass
from datetime import datetime


@dataclass
class Progress:
    good: int
    scrap: int
    setup_left_min: (
        float  # estimate minus setup already under way; 0 once a setup ended or a run began
    )
    parts_left: int  # quantity minus good parts
    actual_setup_min: float | None  # finished setups, added up
    actual_cycle_min: float | None  # finished run time per part made (good + scrap)


def _min(a: datetime, b: datetime) -> float:
    return (b - a).total_seconds() / 60


def progress(op, quantity: int, now: datetime) -> Progress:
    logs = getattr(op, "logs", None) or []  # records without a floor log count as untouched
    setups = [lg for lg in logs if lg.kind == "setup"]
    runs = [lg for lg in logs if lg.kind == "run"]
    setups_done = [lg for lg in setups if lg.end]
    runs_done = [lg for lg in runs if lg.end]

    if runs or setups_done:
        setup_left = 0.0
    elif setups:  # a setup is under way
        setup_left = max(0.0, op.setup_min - _min(setups[0].start, now))
    else:
        setup_left = op.setup_min

    good = sum(lg.good for lg in logs)
    made = sum(lg.good + lg.scrap for lg in runs_done)
    return Progress(
        good=good,
        scrap=sum(lg.scrap for lg in logs),
        setup_left_min=setup_left,
        parts_left=max(0, quantity - good),
        actual_setup_min=sum(_min(lg.start, lg.end) for lg in setups_done) if setups_done else None,
        actual_cycle_min=sum(_min(lg.start, lg.end) for lg in runs_done) / made if made else None,
    )
