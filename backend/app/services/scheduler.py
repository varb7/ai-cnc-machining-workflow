"""Finite-capacity list scheduler, MVP rules (PLANNING.md decision log, 2026-12-05).

- Open jobs are taken in the planner's priority order (rank); due date breaks ties.
- Each operation runs on the machine chosen on the job, one job at a time per machine.
- A job's operations run one after another; each finishes its whole batch before the next starts.
- Running operations stay on their machine from now, ahead of everything else.
- Time is machine time only (no operators), inside one shop-wide calendar, stretched by efficiency.
- Only what is left is booked: good parts logged on the floor and setup already done come off.

Pure code: no database, no clock. The caller passes the records and "now".
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Literal

from .progress import progress

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
JobStatus = Literal["on_time", "at_risk", "late", "blocked", "finished"]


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
        left = timedelta(minutes=minutes)
        start = None
        for s, e in self.windows(t):
            start = start or s
            if left <= e - s:
                return start, s + left
            left -= e - s
        raise AssertionError("unreachable: windows() never ends")

    def working_between(self, a: datetime, b: datetime) -> timedelta:
        total = timedelta()
        for s, e in self.windows(a):
            if s >= b:
                return total
            total += min(e, b) - s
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


@dataclass
class PlannedJob:
    job_id: int
    job_no: str
    due_date: date
    finish: datetime | None  # None when blocked or already finished
    status: JobStatus
    problem: str = ""


@dataclass
class WorkDay:
    start: datetime
    end: datetime


@dataclass
class Plan:
    computed_at: datetime
    operations: list[PlannedOp]
    jobs: list[PlannedJob]
    days: list[WorkDay]  # the working windows the plan covers, at least a week, for the chart


def plan(jobs, machines, calendar, now: datetime) -> Plan:
    cal = WorkCalendar(calendar)
    active = {m.id for m in machines if m.active}
    free: dict[str, datetime] = {}  # machine id -> when it is next free
    ops: list[PlannedOp] = []
    open_jobs = sorted((j for j in jobs if not j.closed), key=lambda j: (j.rank, j.due_date))

    def place(job, op, earliest: datetime) -> datetime:
        left = progress(op, job.quantity, now)  # the floor log cuts it to what is still to do
        minutes = (left.setup_left_min + left.parts_left * op.cycle_min) / cal.efficiency
        start, end = cal.book(max(earliest, free.get(op.machine_id, now)), minutes)
        free[op.machine_id] = end
        ops.append(
            PlannedOp(
                job.id, job.job_no, op.id, op.seq, op.name, op.machine_id, op.status, start, end
            )
        )
        return end

    # 1. what is on a machine right now stays there
    running_end: dict[int, datetime] = {}
    for job in open_jobs:
        for op in job.operations:
            if op.status == "running" and op.machine_id in active:
                running_end[id(op)] = place(job, op, now)

    # 2. everything else, job by job in priority order
    planned = []
    for job in open_jobs:
        t, problem = now, ""
        for op in job.operations:
            if op.status == "done":
                continue
            if op.machine_id not in active:
                problem = f"OP{(op.seq + 1) * 10} is on {op.machine_id}, which is inactive"
                break
            t = running_end[id(op)] if op.status == "running" else place(job, op, t)
        planned.append(_judge(job, t, problem, cal))

    ops.sort(key=lambda o: (o.machine_id, o.start))
    until = max([o.end for o in ops] + [now + timedelta(days=7)])
    days = []
    for s, e in cal.whole_windows(now):
        if s >= until:
            break
        days.append(WorkDay(s, e))
    return Plan(now, ops, planned, days)


def _judge(job, finish: datetime, problem: str, cal: WorkCalendar) -> PlannedJob:
    """Late if it ends after its due date; at risk if less than one working day to spare."""
    if problem:
        return PlannedJob(job.id, job.job_no, job.due_date, None, "blocked", problem)
    if all(op.status == "done" for op in job.operations):
        return PlannedJob(job.id, job.job_no, job.due_date, None, "finished")
    deadline = datetime.combine(job.due_date + timedelta(days=1), time())  # end of the due day
    if finish > deadline:
        status = "late"
    elif cal.working_between(finish, deadline) < cal.day_length:
        status = "at_risk"
    else:
        status = "on_time"
    return PlannedJob(job.id, job.job_no, job.due_date, finish, status)
