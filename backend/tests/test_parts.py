"""Part history: past jobs of a part with their real times, found by words and rough size."""

import pytest

from app.seed import seed
from tests.test_jobs import add_job
from tests.test_shop import LATHE


@pytest.fixture
def shop(client):
    client.post("/api/machines", json=LATHE)
    who = client.post("/api/operators", json={"name": "Ravi", "shift": 1, "setup_types": []})
    return who.json()["id"]


def log(client, job, who, kind, start, end, good=0, scrap=0):
    body = {"operation_id": job["operations"][0]["id"], "operator_id": who, "kind": kind}
    body |= {"start": start, "end": end, "good": good, "scrap": scrap}
    assert client.post("/api/timelogs", json=body).status_code == 201


def parts(client, **params):
    r = client.get("/api/parts", params=params)
    assert r.status_code == 200, r.text
    return r.json()


def test_jobs_of_a_part_with_real_times(client, shop):
    old = add_job(client, job_no="J-1", customer="Apex", material="EN8 bar 40", dia_mm=40)
    log(client, old, shop, "setup", "2026-11-02T08:00:00", "2026-11-02T09:30:00")
    # 100 parts in 4 h: 2.4 min each against the 2.5 estimate
    log(client, old, shop, "run", "2026-11-02T09:30:00", "2026-11-02T13:30:00", good=98, scrap=2)
    add_job(client, job_no="J-2", part="shaft ", revision="B", due_date="2026-12-20")  # same part
    add_job(client, job_no="J-3", part="Flange")

    found = parts(client, q="shaft")
    assert [p["part"] for p in found] == ["Shaft"]
    jobs = found[0]["jobs"]
    assert [j["job_no"] for j in jobs] == ["J-2", "J-1"]  # J-2 is due after J-1 was last worked
    j1 = jobs[1]
    assert (j1["good"], j1["scrap"], j1["last_logged"]) == (98, 2, "2026-11-02T13:30:00")
    op = j1["operations"][0]
    assert (op["setup_min"], op["actual_setup_min"]) == (60, 90)
    assert (op["cycle_min"], op["actual_cycle_min"]) == (2.5, 2.4)
    assert jobs[0]["operations"][0]["actual_cycle_min"] is None  # not made yet
    assert found[0]["dia_mm"] == 40  # J-2 has no size, so the size comes from J-1


def test_every_word_must_match(client, shop):
    add_job(client, job_no="J-1", customer="Apex Pumps", material="EN8 bar 40")
    add_job(client, job_no="J-2", part="Flange", customer="Kiran", material="EN8 plate")
    assert [p["part"] for p in parts(client, q="en8")] == ["Shaft", "Flange"]
    assert [p["part"] for p in parts(client, q="apex EN8")] == ["Shaft"]
    assert [p["part"] for p in parts(client, q="j-2")] == ["Flange"]
    assert parts(client, q="apex plate") == []


def test_rough_size(client, shop):
    add_job(client, job_no="J-1", dia_mm=40, length_mm=120)
    add_job(client, job_no="J-2", part="Pin", dia_mm=12, length_mm=60)
    add_job(client, job_no="J-3", part="Bush")  # no size: found by words only
    assert [p["part"] for p in parts(client, dia=45)] == ["Shaft"]  # 40 is within 20% of 45
    assert parts(client, dia=52) == []
    assert [p["part"] for p in parts(client, dia=40, length=70)] == []
    assert [p["part"] for p in parts(client, length=65)] == ["Pin"]
    assert len(parts(client)) == 3
    assert client.get("/api/parts", params={"dia": 0}).status_code == 422
    r = client.post("/api/jobs", json={"job_no": "J-9", "dia_mm": -1})
    assert r.status_code == 422


def test_sample_shop_has_part_history(client, db):
    seed(db)
    gear = parts(client, q="gear blank")[0]
    assert [j["job_no"] for j in gear["jobs"]][:3] == ["J-2405", "J-2352", "J-2311"]
    shipped = gear["jobs"][1]
    assert shipped["closed"] and shipped["sample"] and shipped["good"] == 1500
    assert [o["actual_setup_min"] for o in shipped["operations"]] == [41, 33]
    assert (gear["dia_mm"], gear["length_mm"]) == (110, 32)
    shipped_now = parts(client, q="J-2398")[0]["jobs"][0]  # shipped sample jobs were made
    assert shipped_now["closed"] and shipped_now["good"] == 300
    assert seed(db) is False  # history is added once


def test_part_last_on_a_machine_comes_first(client, shop):
    ran = add_job(client, job_no="J-1", part="Shaft")
    log(client, ran, shop, "setup", "2026-11-02T08:00:00", "2026-11-02T09:00:00")
    add_job(client, job_no="J-2", part="Flange", due_date="2027-03-01")  # due later, never run
    assert [p["part"] for p in parts(client)] == ["Shaft", "Flange"]
