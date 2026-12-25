"""Floor log: starting and stopping setups and runs, corrections, and what the plan makes of them.

The clock is fixed: Monday 4 Jan 2027, one 8 h shift from 08:00, Monday to Friday, 100% efficiency.
"""

from datetime import datetime

import pytest

from app.routers import floor
from app.seed import seed
from tests.test_jobs import JOB
from tests.test_shop import LATHE

CAL = {
    "shifts_per_day": 1,
    "first_shift_start": "08:00",
    "hours_per_shift": 8,
    "efficiency_pct": 100,
    "working_days": ["mon", "tue", "wed", "thu", "fri"],
    "machines_per_operator": 1,
}


@pytest.fixture
def clock(monkeypatch):
    """Set the time with clock("10:00")."""
    state = {"t": datetime(2027, 1, 4, 9, 0)}
    monkeypatch.setattr(floor, "now", lambda: state["t"])

    def set_time(hhmm: str):
        h, m = map(int, hhmm.split(":"))
        state["t"] = datetime(2027, 1, 4, h, m)

    return set_time


@pytest.fixture
def shop(client):
    """One lathe, one operator, the calendar and a job: 100 parts, 60 min setup, 2.5 min each."""
    client.post("/api/machines", json=LATHE)
    client.put("/api/calendar", json=CAL)
    who = client.post("/api/operators", json={"name": "Ravi", "shift": 1, "setup_types": []})
    job = client.post("/api/jobs", json=JOB).json()
    return {"job": job, "op": job["operations"][0]["id"], "who": who.json()["id"]}


def start(client, shop, kind, **extra):
    body = {"operation_id": shop["op"], "operator_id": shop["who"], "kind": kind} | extra
    return client.post("/api/timelogs", json=body)


def lathe(client):
    return next(m for m in client.get("/api/floor").json()["machines"] if m["id"] == "L-9")


def test_setup_then_run(client, shop, clock):
    r = start(client, shop, "setup")
    assert r.status_code == 201 and r.json()["start"] == "2027-01-04T09:00:00"
    assert r.json()["job_no"] == "J-1" and r.json()["operator"] == "Ravi"
    setup = r.json()["id"]
    assert (
        client.get(f"/api/jobs/{shop['job']['id']}").json()["operations"][0]["status"] == "running"
    )

    # one thing at a time on a machine
    r = start(client, shop, "run")
    assert r.status_code == 409 and "already setting up J-1 OP10" in r.json()["detail"]

    clock("10:00")
    assert client.post(f"/api/timelogs/{setup}/stop", json={}).status_code == 200
    run = start(client, shop, "run").json()["id"]
    clock("11:40")
    r = client.post(f"/api/timelogs/{run}/stop", json={"good": 38, "scrap": 2, "note": "ok"})
    assert r.json()["end"] == "2027-01-04T11:40:00" and r.json()["good"] == 38

    m = lathe(client)
    assert m["current"] is None and m["operator_id"] == shop["who"]
    op = m["ops"][0]
    assert (op["good"], op["scrap"], op["left"]) == (38, 2, 62)
    assert op["actual_setup_min"] == 60 and op["actual_cycle_min"] == 2.5  # 100 min for 40 parts
    # the plan books only what is left: no setup, 62 parts x 2.5 min from now
    assert (op["planned_start"], op["planned_end"]) == (
        "2027-01-04T11:40:00",
        "2027-01-04T14:15:00",
    )


def test_counting_parts_while_the_run_carries_on(client, shop, clock):
    run = start(client, shop, "run").json()["id"]
    clock("10:40")
    r = client.post(f"/api/timelogs/{run}/count", json={"good": 38, "scrap": 2, "note": "ok"})
    assert r.status_code == 201
    second = r.json()
    assert (second["start"], second["end"], second["good"]) == ("2027-01-04T10:40:00", None, 0)
    assert second["operator_id"] == shop["who"] and second["kind"] == "run"

    m = lathe(client)
    assert m["current"]["id"] == second["id"] and m["since"] == "2027-01-04T09:00:00"
    op = m["ops"][0]
    assert (op["good"], op["scrap"], op["left"]) == (38, 2, 62)
    assert op["actual_cycle_min"] == 2.5  # 100 min for 40 parts
    assert op["planned_end"] == "2027-01-04T13:15:00"  # 62 parts x 2.5 min from 10:40

    # a second tap on the old entry does not count the parts twice
    assert client.post(f"/api/timelogs/{run}/count", json={"good": 38}).status_code == 409
    clock("11:30")
    third = client.post(f"/api/timelogs/{second['id']}/count", json={"good": 20}).json()
    assert lathe(client)["since"] == "2027-01-04T09:00:00"
    clock("12:20")
    assert client.post(f"/api/timelogs/{third['id']}/stop", json={"good": 20}).status_code == 200
    m = lathe(client)
    assert m["current"] is None and m["since"] is None and m["ops"][0]["good"] == 78


def test_job_actuals(client, shop, clock):
    url = f"/api/jobs/{shop['job']['id']}/actuals"
    nothing = {"good": 0, "scrap": 0, "setup_min": None, "cycle_min": None}
    assert client.get(url).json() == [{"operation_id": shop["op"]} | nothing]
    setup = start(client, shop, "setup").json()["id"]
    clock("10:15")
    client.post(f"/api/timelogs/{setup}/stop", json={})
    run = start(client, shop, "run").json()["id"]
    clock("11:15")
    client.post(f"/api/timelogs/{run}/count", json={"good": 18, "scrap": 2})
    real = {"good": 18, "scrap": 2, "setup_min": 75, "cycle_min": 3}
    assert client.get(url).json() == [{"operation_id": shop["op"]} | real]
    assert client.get("/api/jobs/999/actuals").status_code == 404


def test_a_count_needs_parts_and_a_run(client, shop, clock):
    setup = start(client, shop, "setup").json()["id"]
    clock("10:00")
    assert client.post(f"/api/timelogs/{setup}/count", json={"good": 1}).status_code == 409
    client.post(f"/api/timelogs/{setup}/stop", json={})
    run = start(client, shop, "run").json()["id"]
    assert client.post(f"/api/timelogs/{run}/count", json={}).status_code == 422
    m = lathe(client)
    assert m["current"]["id"] == run and m["since"] == "2027-01-04T10:00:00"  # not the setup's


def test_setup_under_way_shortens_the_plan(client, shop, clock):
    start(client, shop, "setup")
    clock("09:20")
    m = lathe(client)
    assert m["current"]["kind"] == "setup"
    # 40 min of setup left, then 100 parts x 2.5 min
    assert m["ops"][0]["planned_end"] == "2027-01-04T14:10:00"


def test_marking_done(client, shop, clock):
    run = start(client, shop, "run").json()["id"]
    url = f"/api/operations/{shop['op']}/status"
    assert client.put(url, json={"status": "done"}).status_code == 409  # still running
    clock("13:10")
    client.post(f"/api/timelogs/{run}/stop", json={"good": 100})
    assert lathe(client)["ops"][0]["left"] == 0  # the screen offers "mark done" now
    assert client.put(url, json={"status": "done"}).status_code == 200
    assert lathe(client)["ops"] == []
    assert start(client, shop, "run").status_code == 409  # done operations take no more time


def test_corrections(client, shop, clock):
    clock("12:00")
    # a forgotten setup, added afterwards with its times
    r = start(client, shop, "setup", start="2027-01-04T08:10:00", end="2027-01-04T09:05:00")
    assert r.status_code == 201 and r.json()["end"] == "2027-01-04T09:05:00"
    log = r.json()

    body = {k: log[k] for k in ("operator_id", "kind", "start", "end", "good", "scrap", "note")}
    r = client.put(f"/api/timelogs/{log['id']}", json=body | {"start": "2027-01-04T08:00:00"})
    assert r.json()["start"] == "2027-01-04T08:00:00"
    assert (
        client.put(
            f"/api/timelogs/{log['id']}", json=body | {"end": "2027-01-04T07:00:00"}
        ).status_code
        == 422
    )
    assert (
        client.put(
            f"/api/timelogs/{log['id']}", json=body | {"end": "2027-01-04T13:00:00"}
        ).status_code
        == 422
    )  # future
    assert start(client, shop, "run", start="2027-01-04T12:30:00").status_code == 422  # future
    assert start(client, shop, "run", operator_id=999).status_code == 422

    assert [e["id"] for e in client.get("/api/timelogs?day=2027-01-04").json()] == [log["id"]]
    assert client.get("/api/timelogs?day=2027-01-05").json() == []
    assert client.delete(f"/api/timelogs/{log['id']}").status_code == 204
    assert client.get("/api/timelogs").json() == []


def test_logged_records_are_kept(client, shop, clock):
    start(client, shop, "setup")
    job = shop["job"]
    assert client.delete(f"/api/jobs/{job['id']}").status_code == 409
    other = JOB["operations"][0] | {"name": "Drill"}
    r = client.put(f"/api/jobs/{job['id']}", json=JOB | {"operations": [other]})
    assert r.status_code == 422 and "OP10 has time logged" in r.json()["detail"]
    assert client.delete(f"/api/operators/{shop['who']}").status_code == 409
    assert client.delete("/api/machines/L-9").status_code == 409


def test_sample_shop_has_floor_history(client, db):
    seed(db)
    board = client.get("/api/floor").json()["machines"]
    busy = [m for m in board if m["current"]]
    assert busy and all(m["current"]["kind"] == "run" for m in busy)
    assert all(m["ops"][0]["good"] > 0 and m["ops"][0]["actual_cycle_min"] for m in busy)
    assert seed(db) is False  # history is added once
    assert client.delete("/api/jobs/sample").status_code == 204  # sample history goes with them
    assert client.get("/api/timelogs").json() == []


def put_job(client, shop, **changes):
    job = client.get(f"/api/jobs/{shop['job']['id']}").json()
    ops = [job["operations"][0] | changes.pop("op", {})]
    return client.put(f"/api/jobs/{job['id']}", json=job | {"operations": ops} | changes)


def test_a_job_on_a_machine_cannot_close_move_or_finish(client, shop, clock):
    client.post("/api/machines", json=LATHE | {"id": "L-8"})
    entry = start(client, shop, "run").json()["id"]
    assert put_job(client, shop, customer="New name").status_code == 200  # other edits are fine
    r = put_job(client, shop, closed=True)
    assert r.status_code == 409 and "OP10 is on L-9 now" in r.json()["detail"]
    for field, value in (("machine_id", "L-8"), ("status", "waiting"), ("status", "done")):
        r = put_job(client, shop, op={field: value})
        assert r.status_code == 409
        assert r.json()["detail"][0]["loc"] == ["body", "operations", 0, field]
    clock("10:00")
    client.post(f"/api/timelogs/{entry}/stop", json={"good": 1})
    assert put_job(client, shop, closed=True).status_code == 200


def test_deleting_a_start_made_by_mistake_puts_the_operation_back(client, shop, clock):
    def status():
        return client.get(f"/api/jobs/{shop['job']['id']}").json()["operations"][0]["status"]

    first = start(client, shop, "setup").json()["id"]
    clock("10:00")
    client.post(f"/api/timelogs/{first}/stop", json={})
    second = start(client, shop, "run").json()["id"]
    assert client.delete(f"/api/timelogs/{second}").status_code == 204
    assert status() == "running"  # the setup really happened
    client.delete(f"/api/timelogs/{first}")
    assert status() == "waiting" and client.get("/api/timelogs").json() == []


def test_the_same_hours_cannot_be_logged_twice(client, shop, clock):
    clock("12:00")

    def add(a, b):
        times = {"start": f"2027-01-04T{a}:00", "end": f"2027-01-04T{b}:00"}
        return start(client, shop, "run", **times)

    one = add("09:00", "10:00").json()
    r = add("09:30", "11:00")
    assert r.status_code == 409 and "J-1 OP10 logged from 04 Jan 09:00" in r.json()["detail"]
    two = add("10:00", "11:00")
    assert two.status_code == 201  # end to end is fine
    path = f"/api/timelogs/{two.json()['id']}"
    assert client.put(path, json=two.json() | {"good": 5}).status_code == 200
    assert client.put(path, json=two.json() | {"start": "2027-01-04T09:15:00"}).status_code == 409
    assert client.put(f"/api/timelogs/{one['id']}", json=one | {"end": None}).status_code == 409


def test_a_time_with_a_zone_is_refused_not_a_crash(client, shop, clock):
    assert start(client, shop, "run", start="2027-01-04T08:00:00Z").status_code == 422
