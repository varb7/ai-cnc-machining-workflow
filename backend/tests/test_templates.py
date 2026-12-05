"""Simple-part templates: sizes in, shape, stock, route on fitting machines and tuned times out."""

import pytest

from app.seed import seed
from app.services import templates as t
from tests.test_jobs import add_job
from tests.test_shop import LATHE

MILL = {
    "id": "V-1",
    "name": "Mill",
    "type": "vmc",
    "controller": {"make": "fanuc", "model": "0i-MF", "dialect": "fanuc_m"},
    "envelope": {"x": 600, "y": 400, "z": 450},
    "spindle": {"max_rpm": 8000, "power_kw": 11},
    "tooling": {"stations": 20},
    "options": [],
}


@pytest.fixture
def shop(client):
    client.post("/api/machines", json=LATHE)
    client.post("/api/machines", json=MILL)
    return client


def estimate(client, kind, material="EN8 bar", **dims):
    r = client.post(f"/api/templates/{kind}/estimate", json={"dims": dims, "material": material})
    assert r.status_code == 200, r.text
    return r.json()


def test_every_template_has_sizes_and_a_route(client):
    got = client.get("/api/templates").json()
    assert [x["kind"] for x in got] == ["shaft", "bush", "spacer", "flange", "pin"]
    for x in got:
        assert x["dims"] and x["route"] and not x["changed"]
        assert sum(o["turn_pct"] for o in x["route"]) == 100


def test_materials_are_read_from_how_shops_write_them():
    for text, cls in [
        ("EN8 bar 40", "carbon"),
        ("MS bar 65", "carbon"),
        ("20MnCr5 forging", "alloy"),
        ("EN19", "alloy"),
        ("SS 304 bar 25", "stainless"),
        ("Al 6061 plate", "aluminium"),
        ("Brass bar 32", "brass"),
        ("CI FG260 casting", "cast_iron"),
        ("AISI 316L", "stainless"),
        ("EN8 bar 410 long", "carbon"),  # a bare 410 is a length, not a grade
        ("", "carbon"),
    ]:
        assert t.material_class(text) == cls, text


def test_a_material_the_rules_do_not_know_is_said(shop):
    assert (
        "‘Delrin’ is not a material the rules know"
        in estimate(shop, "bush", material="Delrin", D=30, d=16, L=42)["note"]
    )
    assert "No material entered" in estimate(shop, "bush", material=" ", D=30, d=16, L=42)["note"]
    assert "not a material" not in estimate(shop, "bush", D=30, d=16, L=42)["note"]


def test_cut_away_counts_the_bolt_holes(shop):
    flange = {"D": 150, "T": 20, "d": 50, "h": 80, "H": 15}
    plain, holed = (
        estimate(shop, "flange", **flange)["removed_cm3"],
        estimate(shop, "flange", **flange, n=6, pcd=115, hd=14)["removed_cm3"],
    )
    assert holed - plain == pytest.approx(6 * 3.14159 * 7**2 * 20 / 1000, abs=0.2)


def test_bush_estimate(shop):
    e = estimate(shop, "bush", material="Brass bar 32", D=30, d=16, L=42)
    assert (e["dia_mm"], e["length_mm"]) == (30, 42)
    assert (e["stock_dia_mm"], e["stock_length_mm"]) == (32, 47)  # next bar up from 30 + 2
    assert e["material_label"] == "brass" and e["holes"] is None
    assert [o["machine_type"] for o in e["operations"]] == ["lathe", "lathe"]
    op10 = e["operations"][0]
    assert op10["machine_id"] == LATHE["id"]
    assert 0.3 < op10["cycle_min"] < 2  # a small brass bush is a minute or so a part
    assert e["tuning"]["scope"] == "none" and "not tuned yet" in e["note"]


def test_harder_material_and_bigger_part_take_longer(shop):
    def cycle(**kw):
        return sum(o["cycle_min"] for o in estimate(shop, "shaft", **kw)["operations"])

    assert cycle(material="SS 304", d=40, L=120) > cycle(material="EN8", d=40, L=120)
    assert cycle(d=40, L=240) > cycle(d=40, L=120)


def test_flange_holes_go_to_the_mill(shop):
    e = estimate(shop, "flange", D=150, T=20, d=50, h=80, H=15, n=4, pcd=115, hd=14)
    assert e["holes"] == [4, 115, 14]
    drill = e["operations"][2]
    assert (drill["machine_type"], drill["machine_id"]) == ("vmc", "V-1")
    assert drill["cycle_min"] > t.HANDLING_MIN  # it drills, not just handles


@pytest.mark.parametrize(
    ("kind", "dims", "field", "words"),
    [
        ("bush", {"D": 30, "L": 40}, "d", "Bore is needed"),
        ("bush", {"D": 30, "d": 30, "L": 40}, "d", "Bore must be less than the outside diameter"),
        ("shaft", {"d": 40, "L": 100, "d2": 30}, "l2", "both its diameter and its length"),
        ("flange", {"D": 100, "T": 20, "d": 30, "n": 4, "pcd": 95, "hd": 12}, "pcd", "run off"),
        ("pin", {"d": 10, "L": 50, "hD": 8, "k": 5}, "hD", "more than the diameter"),
    ],
)
def test_sizes_that_make_no_part_are_named(shop, kind, dims, field, words):
    r = shop.post(f"/api/templates/{kind}/estimate", json={"dims": dims})
    assert r.status_code == 422
    problem = r.json()["detail"][0]
    assert problem["loc"] == ["body", "dims", field] and words in problem["msg"]


def test_no_machine_big_enough_is_said(shop):
    op = estimate(shop, "shaft", d=600, L=100)["operations"][0]
    assert op["machine_id"] == "" and "No active lathe" in op["machine_note"]


def test_shop_route_replaces_the_built_in_one_until_reset(shop):
    route = [
        {
            "name": "All in one",
            "machine_type": "lathe",
            "setup_min": 30,
            "turn_pct": 100,
            "drill_pct": 0,
        }
    ]
    r = shop.put("/api/templates/pin", json={"route": route})
    assert r.status_code == 200 and r.json()["changed"]
    assert [o["name"] for o in estimate(shop, "pin", d=10, L=50)["operations"]] == ["All in one"]
    bad = [{**route[0], "turn_pct": 60}]
    r = shop.put("/api/templates/pin", json={"route": bad})
    assert r.status_code == 422 and "add up to 60%" in r.text
    assert shop.delete("/api/templates/pin").status_code == 204
    assert estimate(shop, "pin", d=10, L=50)["operations"][0]["name"].startswith("Turn head")


def test_logged_jobs_tune_the_rules(shop):
    who = shop.post("/api/operators", json={"name": "Ravi", "shift": 1, "setup_types": []}).json()
    e = estimate(shop, "spacer", D=40, d=20, T=10)
    rule = e["operations"][0]
    template = {
        "kind": "spacer",
        "dims": {"D": 40, "d": 20, "T": 10},
        "rule": [{"setup_min": rule["rule_setup_min"], "cycle_min": 1.0}],
    }
    job = add_job(shop, job_no="J-1", part="Spacer", quantity=100, template=template)
    op = job["operations"][0]["id"]
    # 100 parts in 150 min: 1.5 min each against the rules' 1.0; setup 40 against 40
    for kind, start, end, good in [
        ("setup", "2026-11-02T08:00:00", "2026-11-02T08:40:00", 0),
        ("run", "2026-11-02T08:40:00", "2026-11-02T11:10:00", 100),
    ]:
        body = {"operation_id": op, "operator_id": who["id"], "kind": kind}
        body |= {"start": start, "end": end, "good": good}
        assert shop.post("/api/timelogs", json=body).status_code == 201

    e2 = estimate(shop, "spacer", D=40, d=20, T=10)
    tune = e2["tuning"]
    assert (tune["scope"], tune["jobs"], tune["cycle_factor"]) == ("template", 1, 1.5)
    assert e2["operations"][0]["cycle_min"] == pytest.approx(rule["rule_cycle_min"] * 1.5, abs=0.05)
    assert "tuned by 1 logged spacer job: real cycles took 50% longer" in e2["note"]
    # another template has no spacer history of its own, so it borrows the shop's
    assert estimate(shop, "bush", D=40, d=20, L=30)["tuning"]["scope"] == "shop"


def test_sample_shop_tunes_bushes_from_its_history(client, db):
    seed(db)
    e = estimate(client, "bush", material="Brass bar 32", D=30, d=16, L=42)
    assert (e["tuning"]["scope"], e["tuning"]["jobs"]) == ("template", 2)
    assert e["tuning"]["cycle_factor"] > 1  # the sample runs took longer than the bare rules
    assert e["operations"][0]["machine_id"] == "L-3"  # the smallest bar-fed lathe that takes Ø32
