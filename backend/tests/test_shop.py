from app.seed import seed

LATHE = {
    "id": "L-9",
    "name": "Test lathe",
    "type": "lathe",
    "controller": {"make": "fanuc", "model": "0i-TF", "dialect": "fanuc_t"},
    "envelope": {"max_turn_dia": 300},
    "spindle": {"max_rpm": 4000, "power_kw": 11},
    "tooling": {"stations": 12},
}
CALENDAR = {
    "shifts_per_day": 2,
    "first_shift_start": "08:00",
    "hours_per_shift": 8,
    "efficiency_pct": 80,
    "working_days": ["mon", "tue"],
    "machines_per_operator": 2,
}


def test_seed_fills_an_empty_shop_once(client, db):
    assert seed(db) is True
    assert seed(db) is False  # never overwrites existing data
    assert len(client.get("/api/machines").json()) == 6
    assert len(client.get("/api/operators").json()) == 5
    assert client.get("/api/calendar").json()["shifts_per_day"] == 2


def test_sample_flag(client, db):
    assert client.get("/api/sample").json() == {"sample": False}
    seed(db)
    assert client.get("/api/sample").json() == {"sample": True}
    assert client.delete("/api/sample").status_code == 204
    assert client.get("/api/sample").json() == {"sample": False}
    assert len(client.get("/api/machines").json()) == 6  # clearing the label keeps the data


def test_machine_round_trip(client):
    r = client.post("/api/machines", json=LATHE)
    assert r.status_code == 201
    assert r.json()["tooling"] == {"stations": 12, "live_tools": False}
    assert client.post("/api/machines", json=LATHE).status_code == 409

    changed = {k: v for k, v in LATHE.items() if k != "id"} | {"active": False}
    assert client.put("/api/machines/L-9", json=changed).json()["active"] is False

    assert client.delete("/api/machines/L-9").status_code == 204
    assert client.get("/api/machines/L-9").status_code == 404


def test_machine_rejects_bad_specs(client):
    assert client.post("/api/machines", json=LATHE | {"type": "robot"}).status_code == 422
    bad_spindle = LATHE | {"spindle": {"max_rpm": 0, "power_kw": 11}}
    assert client.post("/api/machines", json=bad_spindle).status_code == 422


def test_operator_round_trip(client):
    r = client.post("/api/operators", json={"name": "Test", "shift": 1, "setup_types": ["vmc"]})
    assert r.status_code == 201
    op_id = r.json()["id"]
    body = {"name": "Test", "shift": 2, "setup_types": []}
    assert client.put(f"/api/operators/{op_id}", json=body).json()["shift"] == 2
    assert client.post("/api/operators", json=body | {"setup_types": ["robot"]}).status_code == 422
    assert client.delete(f"/api/operators/{op_id}").status_code == 204


def test_calendar(client):
    assert client.get("/api/calendar").status_code == 404
    assert client.put("/api/calendar", json=CALENDAR).status_code == 200
    assert client.get("/api/calendar").json()["working_days"] == ["mon", "tue"]


def test_calendar_rejects_impossible_days(client):
    too_long = CALENDAR | {"shifts_per_day": 3, "hours_per_shift": 9}  # 27 h
    assert client.put("/api/calendar", json=too_long).status_code == 422
    assert (
        client.put("/api/calendar", json=CALENDAR | {"first_shift_start": "25:00"}).status_code
        == 422
    )
    assert (
        client.put("/api/calendar", json=CALENDAR | {"working_days": ["mon", "mon"]}).status_code
        == 422
    )


TOOL = {
    "id": "T-1",
    "description": "OD roughing holder",
    "kind": "turning",
    "used_on": ["lathe"],
    "insert": "CNMG 120408",
    "quantity": 4,
    "location": "A1",
}


def test_tool_round_trip(client):
    r = client.post("/api/tools", json=TOOL)
    assert r.status_code == 201 and r.json()["size_mm"] is None and r.json()["active"] is True
    assert client.post("/api/tools", json=TOOL).status_code == 409
    changed = {k: v for k, v in TOOL.items() if k != "id"} | {"quantity": 0}
    assert client.put("/api/tools/T-1", json=changed).json()["quantity"] == 0
    assert client.put("/api/tools/T-1", json=changed | {"kind": "hammer"}).status_code == 422
    assert client.put("/api/tools/T-1", json=changed | {"used_on": []}).status_code == 422
    assert client.delete("/api/tools/T-1").status_code == 204
    assert client.get("/api/tools").json() == []


def test_seed_adds_tools_to_a_sample_shop_made_before_there_were_any(client, db):
    seed(db)
    assert len(client.get("/api/tools").json()) == 9
    for t in client.get("/api/tools").json():
        client.delete(f"/api/tools/{t['id']}")
    assert seed(db) is True and len(client.get("/api/tools").json()) == 9
    client.delete("/api/sample")  # now it is a real shop: made-up tools stay out
    for t in client.get("/api/tools").json():
        client.delete(f"/api/tools/{t['id']}")
    assert seed(db) is False and client.get("/api/tools").json() == []
