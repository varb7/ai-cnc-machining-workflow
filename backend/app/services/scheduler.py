"""Finite-capacity list scheduler, MVP rules (PLANNING.md decision log, 2026-12-05).

- Open jobs are taken in the planner's priority order (rank); due date breaks ties.
- Each operation runs on the machine chosen on the job, one job at a time per machine.
- A job's operations run one after another; each finishes its whole batch before the next starts,
  unless the next one has a transfer quantity: then it starts after that many parts, as early as it
  can while never running out of parts once it runs.
- Running operations stay on their machine from now, ahead of everything else; when two are marked
  running on one machine, the one the floor log has on it now goes first.
- Time is machine time only (no operators), inside one shop-wide calendar, stretched by efficiency.
- Only what is left is booked: good parts logged on the floor and setup already done come off.

Pure code: no database, no clock. The caller passes the records and "now".
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from math import ceil
from typing import Literal

from .progress import progress

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
JobStatus = Literal["on_time", "at_risk", "late", "blocked", "finished"]
LOAD_WEEKS = 8  # how far ahead the machine load looks
LONGEST = timedelta(days=3 * 365)  # one operation longer than this is a typing mistake


class TooLong(Exception):
    """An operation that would take years: its quantity or cycle time is wrong."""


class WorkCalendar:
    """When the shop works: one window per working day, from the first shift start for all shifts."""

    def __init__(self, cal):
        h, m = map(int, cal.first_shift_start.split(":"))
        self.start = timedelta(hours=h, minutes=m)
        self.day_length = timedelta(hours=cal.shifts_per_day * cal.hours_per_shift)
        self.days = {DAYS.index(d) for d in cal.working_days}
        self.efficiency = cal.efficiency_pct / 100

    def whole_windows(self, t: datetime):
        """Working windows that end after t, in full, in time order. Never ends."""
        # start a day early: a night shift that began yesterday may still be running at t
        day = datetime.combine(t.date() - timedelta(days=1), time())
        while True:
            if day.weekday() in self.days:
                s = day + self.start
                if s + self.day_length > t:
                    yield s, s + self.day_length
            day += timedelta(days=1)

    def windows(self, t: datetime):
        """Working windows (or what is left of them) after t, in time order. Never ends."""
        for s, e in self.whole_windows(t):
            yield max(s, t), e

    def book(self, t: datetime, minutes: float) -> tuple[datetime, datetime]:
        """Start (first working moment from t) and end of `minutes` of working time."""
        if minutes > LONGEST.total_seconds() / 60:
            raise TooLong
        left = timedelta(minutes=minutes)
        start = None
        for s, e in self.windows(t):
            if s - t > LONGEST:
                raise TooLong
            start = start or s
            if left <= e - s:
                return start, s + left
            left -= e - s
        raise AssertionError("unreachable: windows() never ends")

    def day_to_spare(self, a: datetime, b: datetime) -> bool:
        """Whether at least one full day of working time lies between a and b."""
        total = timedelta()
        for s, e in self.windows(a):
            if s >= b:
                return False
            total += min(e, b) - s
            if total >= self.day_length:  # enough: a far due date is not counted to its end
                return True
        raise AssertionError("unreachable")


@dataclass
class PlannedOp:
    job_id: int
    job_no: str
    operation_id: int | None
    seq: int
    name: str
    machine_id: str
    status: str
    start: datetime
    end: datetime
    minutes: float  # of working time, stretched by efficiency


@dataclass
class PlannedJob:
    job_id: int
    job_no: str
    due_date: date
    finish: datetime | None  # None when blocked or already finished
    status: JobStatus
    problem: str = ""


@dataclass
class Placed:
    """Where an operation landed, for the one after it to overlap with."""

    run_start: datetime  # when its remaining setup is over and parts begin
    end: datetime
    good: int  # parts already made
    cycle: float  # minutes a part, stretched by efficiency


@dataclass
class WorkDay:
    start: datetime
    end: datetime


@dataclass
class LoadWeek:
    start: date  # its Monday
    hours: float  # working hours in it, from now on


@dataclass
class MachineLoad:
    machine_id: str
    free_from: datetime | None  # none: nothing is planned on it
    hours: float
    weeks: list[float]  # hours planned in each LoadWeek


@dataclass
class Plan:
    computed_at: datetime
    operations: list[PlannedOp]
    jobs: list[PlannedJob]
    days: list[WorkDay]  # the working windows the plan covers, at least a week, for the chart
    weeks: list[LoadWeek]
    load: list[MachineLoad]


def plan(jobs, machines, calendar, now: datetime) -> Plan:
    cal = WorkCalendar(calendar)
    active = {m.id for m in machines if m.active}
    free: dict[str, datetime] = {}  # machine id -> when it is next free
    ops: list[PlannedOp] = []
    open_jobs = sorted((j for j in jobs if not j.closed), key=lambda j: (j.rank, j.due_date, j.id))

    def place(job, op, earliest: datetime, before: Placed | None = None) -> Placed:
        left = progress(op, job.quantity, now)  # the floor log cuts it to what is still to do
        setup, cycle = left.setup_left_min / cal.efficiency, op.cycle_min / cal.efficiency
        batch = op.transfer_qty if before else None
        if batch and op.status != "running":
            wait = _wait_for_parts(before, left.good, left.parts_left, batch, setup, cycle)
            earliest = cal.book(before.run_start, wait)[1]
        start, end = cal.book(
            max(earliest, free.get(op.machine_id, now)), setup + left.parts_left * cycle
        )
        if batch and op.status == "running" and left.parts_left:
            # already going: it cannot end before the last parts have come over
            end = max(end, cal.book(before.end, min(batch, left.parts_left) * cycle)[1])
        free[op.machine_id] = end
        ops.append(
            PlannedOp(
                job.id,
                job.job_no,
                op.id,
                op.seq,
                op.name,
                op.machine_id,
                op.status,
                start,
                end,
                setup + left.parts_left * cycle,
            )
        )
        return Placed(cal.book(start, setup)[1], end, left.good, cycle)

    # 1. what is on a machine right now stays there
    placed: dict[int, Placed] = {}
    too_long: set[int] = set()
    running = [
        (job, op, before)
        for job in open_jobs
        for before, op in zip([None, *job.operations], job.operations, strict=False)
        if op.status == "running" and op.machine_id in active
    ]
    # the sort keeps priority order within each group
    running.sort(key=lambda r: not any(lg.end is None for lg in getattr(r[1], "logs", None) or []))
    for job, op, before in running:
        try:
            placed[id(op)] = place(job, op, now, placed.get(id(before)))
        except TooLong:
            too_long.add(id(op))

    # 2. everything else, job by job in priority order
    planned = []
    for job in open_jobs:
        t, problem = now, ""
        before = None  # the operation before, while it still has parts to make
        for op in job.operations:
            if op.status == "done":
                before = None
                continue
            if op.machine_id not in active:
                problem = f"OP{(op.seq + 1) * 10} is on {op.machine_id}, which is inactive"
                break
            try:
                if id(op) in too_long:
                    raise TooLong
                before = placed[id(op)] if op.status == "running" else place(job, op, t, before)
                t = max(t, before.end)  # it may end before an earlier one that is still to do
            except TooLong:
                problem = (
                    f"OP{(op.seq + 1) * 10} would take years on {op.machine_id}; "
                    "check the quantity and the cycle time"
                )
                break
        planned.append(_judge(job, t, problem, cal))

    ops.sort(key=lambda o: (o.machine_id, o.start))
    until = max([o.end for o in ops] + [now + timedelta(days=7)])
    days = []
    for s, e in cal.whole_windows(now):
        if s >= until:
            break
        days.append(WorkDay(s, e))
    weeks, load = _load(ops, machines, cal, now)
    return Plan(now, ops, planned, days, weeks, load)


def _wait_for_parts(
    before: Placed, good: int, left: int, batch: int, setup: float, cycle: float
) -> float:
    """Working minutes after `before` starts making parts until this operation may start.

    Its first batch must have come over by then (a setup needs a part to prove it on), and every
    later one by the time it is needed, so that the machine never stands waiting halfway. The
    whole shop works one calendar, so the times of both operations can be compared as minutes.
    """
    count = max(1, ceil(left / batch))

    def ready(n: int) -> float:
        """When the n-th batch has come over, less the time spent on the ones before it."""
        needed = good + min(n * batch, left)
        return max(0, needed - before.good) * before.cycle - (n - 1) * batch * cycle

    # batches come at an even pace, so the tightest is the first, the last or the last full one
    tightest = max(ready(n) for n in {1, max(1, count - 1), count})
    return max(ready(1), tightest - setup, 0)


def _load(ops, machines, cal: WorkCalendar, now: datetime):
    """Hours planned on each active machine, week by week, against the working hours there are."""
    until = max([o.end for o in ops], default=now)
    weeks: list[LoadWeek] = []
    booked: dict[str, list[float]] = {m.id: [] for m in machines if m.active}
    for whole_start, e in cal.whole_windows(now):
        s = max(whole_start, now)
        monday = whole_start.date() - timedelta(days=whole_start.weekday())
        if not weeks or monday != weeks[-1].start:
            # this week and the next always, then on to the last week with work in it
            if len(weeks) == LOAD_WEEKS or (len(weeks) >= 2 and s >= until):
                break
            weeks.append(LoadWeek(monday, 0))
            for row in booked.values():
                row.append(0)
        weeks[-1].hours += (e - s).total_seconds() / 3600
        for o in ops:
            if o.start < e and o.end > s:
                both = min(o.end, e) - max(o.start, s)
                booked[o.machine_id][-1] += both.total_seconds() / 3600
    load = []
    for m in sorted(booked):
        mine = [o for o in ops if o.machine_id == m]
        free = max((o.end for o in mine), default=None)
        load.append(MachineLoad(m, free, sum(o.minutes for o in mine) / 60, booked[m]))
    return weeks, load


def _judge(job, finish: datetime, problem: str, cal: WorkCalendar) -> PlannedJob:
    """Late if it ends after its due date; at risk if less than one working day to spare."""
    if problem:
        return PlannedJob(job.id, job.job_no, job.due_date, None, "blocked", problem)
    if all(op.status == "done" for op in job.operations):
        return PlannedJob(job.id, job.job_no, job.due_date, None, "finished")
    due = min(job.due_date, date.max - timedelta(days=1))
    deadline = datetime.combine(due + timedelta(days=1), time())  # end of the due day
    if finish > deadline:
        status = "late"
    elif not cal.day_to_spare(finish, deadline):
        status = "at_risk"
    else:
        status = "on_time"
    return PlannedJob(job.id, job.job_no, job.due_date, finish, status)
