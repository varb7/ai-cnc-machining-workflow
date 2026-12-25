from app.seed import HISTORY, JOBS, seed
from tests.test_shop import LATHE

JOB = {
    "job_no": "J-1",
    "customer": "Test Co",
    "part": "Shaft",
    "quantity": 100,
    "due_date": "2027-01-15",
    "operations": [{"name": "Turn", "machine_id": "L-9", "setup_min": 60, "cycle_min": 2.5}],
}


def add_job(client, **changes):
    r = client.post("/api/jobs", json=JOB | changes)
    assert r.status_code == 201, r.text
    return r.json()


def test_job_round_trip(client):
    client.post("/api/machines", json=LATHE)
    job = add_job(client)
    assert job["rank"] == 0 and job["closed"] is False and job["sample"] is False
    assert job["operations"][0]["status"] == "waiting"
    assert client.post("/api/jobs", json=JOB).status_code == 409  # job numbers are unique

    # editing keeps an operation's id, adds new ones and drops the ones left out
    op_id = job["operations"][0]["id"]
    ops = [job["operations"][0] | {"status": "done"}, JOB["operations"][0] | {"name": "Drill"}]
    r = client.put(f"/api/jobs/{job['id']}", json=JOB | {"operations": ops})
    assert [(o["id"] == op_id, o["name"], o["status"]) for o in r.json()["operations"]] == [
        (True, "Turn", "done"),
        (False, "Drill", "waiting"),
    ]
    r = client.put(f"/api/jobs/{job['id']}", json=JOB | {"operations": ops[1:]})
    assert [o["name"] for o in r.json()["operations"]] == ["Drill"]

    assert client.delete(f"/api/jobs/{job['id']}").status_code == 204
    assert client.get(f"/api/jobs/{job['id']}").status_code == 404


def test_job_rejects_bad_input(client):
    client.post("/api/machines", json=LATHE)
    assert client.post("/api/jobs", json=JOB | {"quantity": 0}).status_code == 422
    assert client.post("/api/jobs", json=JOB | {"operations": []}).status_code == 422
    unknown = {"name": "Mill", "machine_id": "V-99", "setup_min": 10, "cycle_min": 1}
    r = client.post("/api/jobs", json=JOB | {"operations": [JOB["operations"][0], unknown]})
    assert r.status_code == 422
    assert r.json()["detail"][0]["loc"] == ["body", "operations", 1, "machine_id"]


def test_reorder_and_list_order(client):
    client.post("/api/machines", json=LATHE)
    a, b, c = (add_job(client, job_no=n)["id"] for n in ("A", "B", "C"))
    assert client.put("/api/jobs/order", json=[c, a, b]).status_code == 204
    client.put(f"/api/jobs/{a}", json=JOB | {"job_no": "A", "closed": True})
    assert [j["job_no"] for j in client.get("/api/jobs").json()] == ["C", "B", "A"]  # closed last
    assert client.put("/api/jobs/order", json=[c, 999]).status_code == 422


def test_machine_in_a_job_cannot_be_deleted(client):
    client.post("/api/machines", json=LATHE)
    add_job(client)
    r = client.delete("/api/machines/L-9")
    assert r.status_code == 409 and "J-1" in r.json()["detail"]


def test_sample_jobs(client, db):
    assert seed(db) is True
    jobs = client.get("/api/jobs").json()
    assert len(jobs) == len(JOBS) + len(HISTORY) and all(j["sample"] for j in jobs)
    assert seed(db) is False  # never adds them twice

    add_job(client, operations=[JOB["operations"][0] | {"machine_id": "L-1"}])
    assert client.delete("/api/jobs/sample").status_code == 204
    assert [j["job_no"] for j in client.get("/api/jobs").json()] == ["J-1"]


def test_a_reopened_job_goes_to_the_bottom(client):
    client.post("/api/machines", json=LATHE)
    a, b, c = (add_job(client, job_no=n) for n in ("A", "B", "C"))
    a = client.put(f"/api/jobs/{a['id']}", json=a | {"closed": True}).json()
    client.put("/api/jobs/order", json=[c["id"], b["id"]])
    client.put(f"/api/jobs/{a['id']}", json=a | {"closed": False})
    assert [j["job_no"] for j in client.get("/api/jobs").json()] == ["C", "B", "A"]


def test_overlap_is_kept_except_on_the_first_operation(client):
    client.post("/api/machines", json=LATHE)
    op = JOB["operations"][0] | {"transfer_qty": 20}
    job = add_job(client, operations=[op, op])
    assert [o["transfer_qty"] for o in job["operations"]] == [None, 20]
    bad = JOB | {"job_no": "J-2", "operations": [op | {"transfer_qty": 0}]}
    assert client.post("/api/jobs", json=bad).status_code == 422
