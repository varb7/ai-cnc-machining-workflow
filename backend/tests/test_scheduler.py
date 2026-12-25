"""Scheduler with fixed inputs and hand-checked answers.

Default calendar: one 8 h shift from 08:00, Monday to Friday, 100% efficiency.
4 Jan 2027 is a Monday.
"""

import random
from datetime import date, datetime, timedelta
from math import ceil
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


def op(machine, setup, cycle, status="waiting", seq=0, batch=None, logs=()):
    return NS(
        id=None,
        seq=seq,
        name="",
        machine_id=machine,
        setup_min=setup,
        cycle_min=cycle,
        status=status,
        transfer_qty=batch,
        logs=list(logs),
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


# ---- overlap: parts move on a batch at a time ----
def made(good, start, end):
    return NS(kind="run", start=start, end=end, good=good, scrap=0)


def test_overlap_starts_after_the_first_batch_when_the_next_operation_is_slower():
    # OP10: 60 min setup, 100 x 1 min; the first 20 are over at 09:20. OP20 at 2 min a part
    # never catches up, so it starts then: 200 min, to 12:40 (whole batches: 10:40 to 14:00)
    p = plan([job(1, 0, 100, [op("L-1", 60, 1), op("V-1", 0, 2, batch=20)])], MACHINES, cal(), MON)
    assert times(p, 1) == [("L-1", at(4, 8), at(4, 10, 40)), ("V-1", at(4, 9, 20), at(4, 12, 40))]


def test_overlap_waits_so_a_faster_operation_never_runs_out_of_parts():
    # OP10 makes the last 20 of 100 at 11:20. OP20 has done the other 80 by then if it starts
    # 80 min before, at 10:00; it ends at 11:40
    ops = [op("L-1", 0, 2), op("V-1", 0, 1, batch=20)]
    p = plan([job(1, 0, 100, ops)], MACHINES, cal(), MON)
    assert times(p, 1)[1] == ("V-1", at(4, 10), at(4, 11, 40))
    # its setup is done while it waits, but not before there is a part to set up with (08:40)
    ops[1].setup_min = 30
    p = plan([job(1, 0, 100, ops)], MACHINES, cal(), MON)
    assert times(p, 1)[1] == ("V-1", at(4, 9, 30), at(4, 11, 40))
    ops[1].setup_min = 100
    p = plan([job(1, 0, 100, ops)], MACHINES, cal(), MON)
    assert times(p, 1)[1] == ("V-1", at(4, 8, 40), at(4, 12))


def test_overlap_counts_parts_already_made():
    # 50 made on OP10 and 10 of them through OP20: a batch of 40 is lying ready
    log = made(50, at(4, 6), at(4, 7))
    ops = [op("L-1", 0, 1, "running", logs=[log]), op("V-1", 0, 3, batch=40)]
    ops[1].logs = [made(10, at(4, 7), at(4, 7, 30))]
    p = plan([job(1, 0, 100, ops)], MACHINES, cal(), MON)
    assert times(p, 1) == [("L-1", at(4, 8), at(4, 8, 50)), ("V-1", at(4, 8), at(4, 12, 30))]


def test_overlap_when_both_are_running_ends_after_the_last_parts_come_over():
    ops = [op("L-1", 0, 3, "running"), op("V-1", 0, 1, "running", batch=20)]
    p = plan([job(1, 0, 100, ops)], MACHINES, cal(), MON)
    assert times(p, 1) == [("L-1", at(4, 8), at(4, 13)), ("V-1", at(4, 8), at(4, 13, 20))]


def test_a_batch_as_big_as_the_order_is_no_overlap():
    whole = plan([job(1, 0, 50, [op("L-1", 9, 3), op("V-1", 5, 1)])], MACHINES, cal(), MON)
    ops = [op("L-1", 9, 3), op("V-1", 5, 1, batch=50)]
    assert times(plan([job(1, 0, 50, ops)], MACHINES, cal(), MON), 1) == times(whole, 1)


def test_overlap_against_a_part_by_part_simulation():
    """Every batch is there when it is needed, and starting any sooner would break that."""
    rnd = random.Random(5)
    c = cal(hours_per_shift=24, working_days=["mon", "tue", "wed", "thu", "fri", "sat", "sun"])
    c.first_shift_start = "00:00"
    for _ in range(300):
        qty, batch = rnd.randint(1, 60), rnd.randint(1, 60)
        ca, cb = rnd.randint(1, 9), rnd.randint(1, 9)
        sa, sb = rnd.randint(0, 40), rnd.randint(0, 40)
        ops = [op("L-1", sa, ca), op("V-1", sb, cb, batch=batch)]
        p = plan([job(1, 0, qty, ops)], MACHINES, c, MON)
        start = next(o.start for o in p.operations if o.machine_id == "V-1")

        def fits(start, qty=qty, batch=batch, ca=ca, cb=cb, sa=sa, sb=sb):
            for n in range(ceil(qty / batch)):
                over = MON + timedelta(minutes=sa + min((n + 1) * batch, qty) * ca)
                needed = start + timedelta(minutes=sb + n * batch * cb)
                if over > (start if n == 0 else needed):
                    return False
            return True

        assert fits(start) and not fits(start - timedelta(seconds=1))


# ---- machine load ----
def test_machine_load_by_week():
    wed = at(6, 12)  # 4 h left today, Thursday and Friday: 20 h this week
    jobs = [job(1, 0, 1, [op("L-1", 0, 26 * 60)]), job(2, 1, 1, [op("L-1", 0, 60)])]
    p = plan(jobs, MACHINES, cal(), wed)
    assert [(w.start, w.hours) for w in p.weeks] == [
        (date(2027, 1, 4), 20),
        (date(2027, 1, 11), 40),
    ]
    busy, idle = p.load  # the inactive machine is left out
    assert (busy.machine_id, busy.weeks, busy.hours) == ("L-1", [20, 7], 27)
    assert busy.free_from == at(11, 15)
    assert (idle.machine_id, idle.weeks, idle.hours, idle.free_from) == ("V-1", [0, 0], 0, None)


def test_machine_load_stops_at_eight_weeks():
    p = plan([job(1, 0, 1, [op("L-1", 0, 500 * 60)])], MACHINES, cal(), MON)
    assert len(p.weeks) == 8 and p.load[0].weeks == [40] * 8 and p.load[0].hours == 500
