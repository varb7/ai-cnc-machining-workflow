"""Scheduler with fixed inputs and hand-checked answers.

Default calendar: one 8 h shift from 08:00, Monday to Friday, 100% efficiency.
4 Jan 2027 is a Monday.
"""

from datetime import date, datetime
from types import SimpleNamespace as NS

from app.seed import seed
from app.services.scheduler import plan

MON = datetime(2027, 1, 4, 8, 0)


def cal(**changes):
    base = {
        "shifts_per_day": 1,
        "first_shift_start": "08:00",
        "hours_per_shift": 8,
        "efficiency_pct": 100,
        "working_days": ["mon", "tue", "wed", "thu", "fri"],
    }
    return NS(**base | changes)


def op(machine, setup, cycle, status="waiting", seq=0):
    return NS(
        id=None,
        seq=seq,
        name="",
        machine_id=machine,
        setup_min=setup,
        cycle_min=cycle,
        status=status,
    )


def job(id, rank, qty, ops, due=date(2027, 2, 1), closed=False):
    for i, o in enumerate(ops):
        o.seq = i
    return NS(
        id=id,
        job_no=f"J-{id}",
        rank=rank,
        quantity=qty,
        due_date=due,
        closed=closed,
        operations=ops,
    )


MACHINES = [NS(id="L-1", active=True), NS(id="V-1", active=True), NS(id="L-9", active=False)]


def times(p, job_id):
    return [(o.machine_id, o.start, o.end) for o in p.operations if o.job_id == job_id]


def at(day, hour, minute=0):
    return datetime(2027, 1, day, hour, minute)


def test_operations_in_sequence_and_machines_shared_by_priority():
    a = job(1, 0, 100, [op("L-1", 60, 3), op("V-1", 120, 0.01)])  # 6 h, then 2 h 1 min
    b = job(2, 1, 10, [op("L-1", 60, 18)])  # 4 h, waits for L-1
    p = plan([b, a], MACHINES, cal(), MON)  # list order does not matter, rank does
    assert times(p, 1) == [("L-1", at(4, 8), at(4, 14)), ("V-1", at(4, 14), at(5, 8, 1))]
    # L-1 is free at 14:00; 2 h left today, the other 2 h on Tuesday morning
    assert times(p, 2) == [("L-1", at(4, 14), at(5, 10))]
    assert p.jobs[0].finish == at(5, 8, 1)
    # chart columns: whole working days from today, a week ahead (Sat and Sun left out)
    assert [(d.start, d.end) for d in p.days] == [(at(n, 8), at(n, 16)) for n in (4, 5, 6, 7, 8)]


def test_due_date_breaks_ties_and_closed_jobs_are_ignored():
    late_due = job(1, 0, 1, [op("L-1", 60, 60)], due=date(2027, 3, 1))
    soon_due = job(2, 0, 1, [op("L-1", 60, 60)], due=date(2027, 1, 20))
    gone = job(3, 0, 1, [op("L-1", 60, 60)], closed=True)
    p = plan([late_due, soon_due, gone], MACHINES, cal(), MON)
    assert [o.job_id for o in p.operations] == [2, 1]


def test_efficiency_stretches_time():
    p = plan([job(1, 0, 1, [op("L-1", 60, 180)])], MACHINES, cal(efficiency_pct=50), MON)
    assert times(p, 1) == [("L-1", at(4, 8), at(4, 16))]  # 4 h of work fills an 8 h day


def test_weekends_and_time_outside_shifts_are_skipped():
    friday_3pm = at(8, 15)
    p = plan([job(1, 0, 1, [op("L-1", 0, 120)])], MACHINES, cal(), friday_3pm)
    assert times(p, 1) == [("L-1", at(8, 15), at(11, 9))]  # 1 h Friday, 1 h Monday

    saturday = at(9, 10)
    p = plan([job(1, 0, 1, [op("L-1", 0, 60)])], MACHINES, cal(), saturday)
    assert times(p, 1) == [("L-1", at(11, 8), at(11, 9))]


def test_night_shift_running_past_midnight():
    nights = cal(first_shift_start="22:00")  # Mon 22:00 to Tue 06:00, and so on
    p = plan([job(1, 0, 1, [op("L-1", 0, 240)])], MACHINES, nights, at(5, 3))
    # starts inside Monday's night shift: 3 h until 06:00, the last hour from 22:00 Tuesday
    assert times(p, 1) == [("L-1", at(5, 3), at(5, 23))]


def test_running_operation_keeps_its_machine_and_done_ones_are_skipped():
    urgent = job(1, 0, 1, [op("L-1", 0, 60)])
    on_machine = job(
        2, 5, 1, [op("L-1", 0, 120, "done"), op("L-1", 0, 120, "running"), op("V-1", 0, 60)]
    )
    p = plan([urgent, on_machine], MACHINES, cal(), MON)
    assert times(p, 2) == [("L-1", at(4, 8), at(4, 10)), ("V-1", at(4, 10), at(4, 11))]
    assert times(p, 1) == [("L-1", at(4, 10), at(4, 11))]  # waits for the running job


def test_job_status():
    def status(due, minutes):
        p = plan([job(1, 0, 1, [op("L-1", 0, minutes)], due=due)], MACHINES, cal(), MON)
        return p.jobs[0].status

    assert status(date(2027, 1, 4), 9 * 60) == "late"  # ends Tuesday, due Monday
    assert status(date(2027, 1, 5), 9 * 60) == "at_risk"  # ends Tue 09:00, 7 h to spare
    assert status(date(2027, 1, 5), 60) == "on_time"  # ends Mon 09:00, a full day to spare
    assert status(date(2027, 1, 1), 60) == "late"  # already past due


def test_blocked_and_finished_jobs():
    stuck = job(1, 0, 1, [op("L-9", 0, 60)])
    shipped_soon = job(2, 1, 1, [op("L-1", 0, 60, "done")])
    p = plan([stuck, shipped_soon], MACHINES, cal(), MON)
    assert [(j.status, j.finish) for j in p.jobs] == [("blocked", None), ("finished", None)]
    assert "L-9" in p.jobs[0].problem and p.operations == []


def test_schedule_endpoint(client, db):
    assert client.get("/api/schedule").status_code == 404  # no calendar yet
    seed(db)
    s = client.get("/api/schedule").json()
    assert len(s["jobs"]) == 6  # the open sample jobs
    assert {j["status"] for j in s["jobs"]} <= {"on_time", "at_risk", "late"}
    j2401 = next(j for j in s["jobs"] if j["job_no"] == "J-2401")
    assert j2401["status"] == "late"  # it was due two days ago
    for o in s["operations"]:
        assert o["start"] < o["end"]


def test_job_finishes_with_its_last_operation_even_if_a_later_one_runs_first():
    j = job(1, 0, 1, [op("L-1", 0, 300), op("V-1", 0, 60, "running")])
    p = plan([j], MACHINES, cal(), MON)
    assert p.jobs[0].finish == at(4, 13)  # OP10 takes 5 h; OP20 alone would say 09:00


def test_what_the_floor_log_has_on_the_machine_goes_first():
    urgent = job(1, 0, 1, [op("L-1", 0, 60, "running")])  # started earlier, off the machine now
    on_now = job(2, 1, 1, [op("L-1", 0, 60, "running")])
    on_now.operations[0].logs = [NS(kind="run", start=MON, end=None, good=0, scrap=0)]
    p = plan([urgent, on_now], MACHINES, cal(), MON)
    assert [o.job_id for o in p.operations] == [2, 1]


def test_a_mistyped_job_is_blocked_and_does_not_stop_the_plan():
    for status in ("waiting", "running"):
        wrong = job(1, 0, 10**9, [op("L-1", 0, 50, status)])
        far = job(2, 1, 1, [op("L-1", 0, 60)], due=date(9999, 12, 31))
        p = plan([wrong, far], MACHINES, cal(), MON)
        assert [j.status for j in p.jobs] == ["blocked", "on_time"]
        assert "check the quantity" in p.jobs[0].problem
        assert times(p, 2) == [("L-1", at(4, 8), at(4, 9))]
