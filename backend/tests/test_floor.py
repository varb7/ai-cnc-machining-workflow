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
