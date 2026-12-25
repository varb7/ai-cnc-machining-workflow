"""Backplot: every expected number here is worked out by hand in the comment beside it."""

import math

import pytest

from app import files
from app.services.backplot import Machine, backplot, read_program
from tests.test_files import upload
from tests.test_jobs import JOB, add_job
from tests.test_shop import LATHE as LATHE_ROW

# rapid 12,000 mm/min = 200 mm/s, so rapid times come out round
LATHE = Machine(id="L-9", max_rpm=4000, rapid_mm_min=12000, tool_change_s=2, max_dia=300, max_len=500,
                home=(200, 100))  # fmt: skip


def run(text: str, **kw):
    return backplot(text, Machine(**{**LATHE.__dict__, **kw}))


def errors(r):
    return [p for p in r.problems if p.level == "error"]


def test_straight_cut_at_fixed_rpm():
    r = run("""
        G21 G99
        T0101
        G97 S1000 M3
        G0 X50. Z0.
        G1 Z-100. F0.2
        M30
    """)
    # cut: 100 mm at 0.2 mm/rev x 1000 rpm = 200 mm/min -> 30 s
    assert r.cut_s == pytest.approx(30)
    # rapid from home X200 Z100 to X50 Z0: 75 mm in X (a radius), 100 mm in Z; the longer sets it: 0.5 s
    assert r.rapid_s == pytest.approx(0.5)
    assert r.total_s == pytest.approx(30.5)
    assert r.complete and not errors(r)
    assert [m.line for m in r.moves] == [5, 6]


def test_feed_per_minute():
    r = run("G98 G0 X50. Z0.\nG1 Z-100. F300.\nM30")  # 100 mm at 300 mm/min = 20 s
    assert r.cut_s == pytest.approx(20)


def test_constant_surface_speed_times_each_diameter():
    # face X100 -> X50 at 157.08 m/min, 0.1 mm/rev: rpm = 1000 Vc / (pi D) = 50,000 / D (radius r: D = 2r)
    # time = integral of dr / (f n) = integral 2r / 5000 dr from 25 to 50 = (50^2 - 25^2) / 5000 min = 22.5 s
    r = run(f"G0 X100. Z0.\nG96 S{50 * math.pi:.6f} M3\nG1 X50. F0.1\nM30")
    assert r.cut_s == pytest.approx(22.5, abs=0.01)


def test_g50_caps_the_spindle_near_the_centre():
    # face X100 -> X0 at 200 m/min, 0.2 mm/rev, G50 S2000. rpm = 100,000 / (pi r), capped at 2000
    # below r = 100,000 / (2000 pi) = 15.92 mm
    knee = 100_000 / (2000 * math.pi)
    fast = math.pi / (0.2 * 100_000) * (50**2 - knee**2) / 2  # minutes, uncapped part
    slow = knee / (0.2 * 2000)  # minutes at the cap
    r = run("G50 S2000\nG0 X100. Z0.\nG96 S200. M3\nG1 X0. F0.2\nM30")
    assert r.cut_s == pytest.approx((fast + slow) * 60, abs=0.05)
    assert not [p for p in r.problems if "no G50" in p.text]


def test_no_g50_under_g96_warns():
    r = run("G0 X100. Z0.\nG96 S200. M3\nG1 X0. F0.2\nM30")
    assert any("no G50" in p.text and p.line == 3 for p in r.problems)


def test_rpm_over_the_machine_top_speed():
    r = run("G97 S5000 M3\nG0 X50. Z0.\nG1 Z-10. F0.1\nM30")
    w = [p for p in r.problems if p.level == "warning"]
    assert w and w[0].line == 3 and "4,000" in w[0].text


def test_cut_with_the_spindle_stopped_is_an_error():
    r = run("G0 X50. Z0.\nG1 Z-10. F0.1\nM30")
    assert errors(r)[0].line == 2 and "spindle stopped" in errors(r)[0].text
    assert not r.complete


def test_a_line_it_cannot_read_is_skipped_and_named():
    blocks, problems = read_program("G0 X50. Z2.\nG1 X4O.5 Z-30.\nG1 Z-40. F0.2")
    assert [b.line for b in blocks] == [1, 3]
    assert problems[0].line == 2 and "X4O.5" in problems[0].text


def test_comments_block_delete_and_several_m_codes():
    (b,) = read_program("/N10 G0 X50. Z2. M3 M8 (ROUGH OD) ;")[0]
    assert b.n == 10 and b.m == [3, 8] and b.words == {"X": 50.0, "Z": 2.0}


def test_macro_lines_are_refused_not_guessed():
    _, problems = read_program("#100 = 5\nG0 X#100")
    assert [p.line for p in problems] == [1, 2]


SHAPE = """\
G97 S1000 M3
T0101
G0 X52. Z2.
G71 U2. R0.5
G71 P10 Q30 U0 W0 F0.2
N10 G0 X30.
N20 G1 Z-40.
N30 X52.
G70 P10 Q30 F0.1
M30
"""


def test_g71_roughs_in_passes_down_to_the_shape():
    r = run(SHAPE)
    # start radius 26, depth 2: passes at radius 24, 22, 20, 18, 16 (14 would be inside the 15 of X30)
    along = [
        m
        for m in r.moves
        if m.line == 5 and m.kind == "cut" and m.pts[0][1] == 2 and m.pts[-1][1] == -40
    ]
    # then the last pass follows the shape itself, along X30
    assert [m.pts[0][0] for m in along] == [48, 44, 40, 36, 32, 30]
    assert not errors(r)


def test_g71_skips_its_shape_and_g70_finishes_it():
    r = run(SHAPE)
    lines = [m.line for m in r.moves]
    # the shape lines (6-8) only run inside G70 (line 9), after the roughing (line 5)
    assert lines.index(7) > max(i for i, n in enumerate(lines) if n == 5)
    finish = next(m for m in r.moves if m.line == 7)
    assert finish.pts == [(30, 2), (30, -40)]
    # 42 mm at 0.1 mm/rev x 1000 rpm: 25.2 s
    assert finish.seconds == pytest.approx(25.2)
    assert r.moves[-1].pts[-1] == (52, 2)  # G70 ends back at its start point


def test_cycle_pointing_at_a_missing_line():
    r = run("G97 S1000 M3\nG0 X52. Z2.\nG71 U2. R0.5\nG71 P10 Q99 F0.2\nN10 G0 X30.\nM30")
    assert errors(r)[0].line == 4 and "N99" in errors(r)[0].text


def test_arc_by_radius_bulges_the_right_way():
    # G3 X30 Z-5 R5 from X20 Z0: a convex corner, centre at radius 10, Z-5
    r = run("G97 S500 M3\nG0 X20. Z0.\nG3 X30. Z-5. R5. F0.1\nM30")
    arc = r.moves[-1].pts
    for x, z in arc:
        assert math.hypot(x / 2 - 10, z + 5) == pytest.approx(5, abs=1e-6)
    mid = arc[len(arc) // 2]
    assert mid[0] / 2 == pytest.approx(10 + 5 * math.sin(math.pi / 4), abs=0.2)  # out, not in
    assert mid[1] == pytest.approx(-5 + 5 * math.cos(math.pi / 4), abs=0.2)


def test_arc_radius_too_small():
    r = run("G97 S500 M3\nG0 X20. Z0.\nG2 X40. Z-20. R5. F0.1\nM30")
    assert errors(r)[0].line == 3 and "too small" in errors(r)[0].text


def test_g76_thread_passes():
    # height 0.92, first cut 0.3, at least 0.05 more each time: 0.3 sqrt(n) for n = 1..9 (0.9), then 0.92,
    # then one finishing pass (P01....): 11 passes
    r = run("G97 S800 M3\nG0 X22. Z5.\nG76 P010060 Q50 R0.02\nG76 X18.16 Z-20. P920 Q300 F1.5\nM30")
    threads = [m for m in r.moves if m.kind == "thread"]
    assert len(threads) == 11
    assert threads[-1].pts[0][0] == pytest.approx(18.16)
    # each pass: 25 mm at 1.5 mm/rev x 800 rpm = 1.25 s
    assert threads[0].seconds == pytest.approx(1.25)
    assert {m.pitch for m in threads} == {1.5}  # for drawing the thread in 3D


def test_g75_grooves_in_pecks():
    # from X52 Z-5 to X40 Z-10: grooves at Z-5, -7, -9, -10; pecks of 1 mm (radius) = 2 mm on the diameter
    r = run("G97 S600 M3\nG0 X52. Z-5.\nG75 R0.5\nG75 X40. Z-10. P1000 Q2000 F0.05\nM30")
    bottoms = [m for m in r.moves if m.kind == "cut" and m.pts[-1][0] == 40]
    assert [m.pts[-1][1] for m in bottoms] == [-5, -7, -9, -10]
    assert sum(1 for m in r.moves if m.kind == "cut") == 4 * 6


def test_tool_changes_are_counted():
    r = run("T0101\nG97 S1000 M3\nG0 X50. Z0.\nT0202\nG0 X40.\nT0200\nM30")
    assert r.other_s == 2  # one change: T0200 only cancels the offset
    assert [t["tool"] for t in r.tools] == [1, 2]


def test_dwell():
    assert run("G4 X1.5\nG4 P500\nG0 X10.\nM30").other_s == pytest.approx(2.0)


def test_numbers_without_a_decimal_point():
    calc = run("G0 X50 Z2\nM30")
    assert calc.moves[0].pts[-1] == (50, 2)
    assert any("3401" in p.text for p in calc.problems)
    std = run("G0 X50 Z2\nM30", calculator_input=False)
    assert std.moves[0].pts[-1] == pytest.approx((0.05, 0.002))


def test_inch_program_is_drawn_in_mm():
    r = run("G20 G98\nG0 X2. Z0.\nG1 Z-1. F10.\nM30")
    assert r.moves[-1].pts[-1] == pytest.approx((50.8, -25.4))
    assert r.cut_s == pytest.approx(6)  # 1 in at 10 in/min


def test_g28_goes_home_and_m30_ends():
    r = run("G0 X50. Z2.\nG28 U0. W0.\nM30\nG0 X10. Z10.")
    assert r.moves[-1].pts[-1] == (200, 100)
    assert all(m.line < 3 for m in r.moves)


def test_unknown_g_code_and_subprogram():
    r = run("G0 X50. Z2.\nG12.1\nM98 P1234\nM30")
    assert [p.line for p in errors(r)] == [2, 3]


def test_travel_beyond_the_machine():
    r = run("G97 S300 M3\nG0 X320. Z2.\nG1 Z-10. F0.2\nM30")
    assert any("Ø320" in p.text and p.line == 3 for p in r.problems)


def test_empty_program():
    r = run("%\nO1000\n%")
    assert not r.complete and errors(r)[0].text.startswith("nothing")


# ---- the API ----
MILL = {**LATHE_ROW, "id": "V-9", "type": "vmc", "envelope": {"x": 600, "y": 400, "z": 450}}


def test_api_backplots_on_a_machine_from_the_shop(client):
    client.post("/api/machines", json=LATHE_ROW)  # top speed 4000, no motion set: 20 m/min rapids
    r = client.post(
        "/api/backplot",
        json={"machine_id": "L-9", "program": "G97 S5000 M3\nG0 X50. Z0.\nG1 Z-10. F0.1\nM30"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["moves"][1] == {
        "kind": "cut",
        "line": 3,
        "tool": 0,
        "seconds": 1.2,
        "pts": [[50, 0], [50, -10]],
        "pitch": None,
    }
    assert any("4,000" in p["text"] for p in body["problems"])
    assert body["complete"] is True


def test_api_uses_the_machines_own_rapid_rate(client):
    client.post(
        "/api/machines", json={**LATHE_ROW, "motion": {"rapid_mm_min": 6000, "tool_change_s": 3}}
    )
    body = client.post(
        "/api/backplot", json={"machine_id": "L-9", "program": "G0 X300. Z50.\nM30"}
    ).json()
    # from the park position X300 Z150: 100 mm in Z at 100 mm/s = 1 s
    assert body["rapid_s"] == pytest.approx(1)


def test_api_refuses_a_mill_and_an_unknown_machine(client):
    client.post("/api/machines", json=MILL)
    r = client.post("/api/backplot", json={"machine_id": "V-9", "program": "G0 X1."})
    assert r.status_code == 422 and "VMC" in r.json()["detail"]
    assert (
        client.post("/api/backplot", json={"machine_id": "X-1", "program": ""}).status_code == 404
    )


def test_machine_motion_defaults_and_round_trip(client):
    m = client.post("/api/machines", json=LATHE_ROW).json()
    assert m["motion"] == {"rapid_mm_min": 20000, "tool_change_s": 1.5}
    assert m["controller"]["calculator_input"] is True


# ---- a program on an operation ----
PROGRAM = b"G97 S1000 M3\nG0 X50. Z0.\nG1 Z-100. F0.2\nM30\n"  # 30 s of cutting


def test_program_files_are_their_own_kind():
    assert [files.kind_of(n) for n in ("O1001", "o1001.txt", "pin.NC", "pin.tap", "notes.txt")] == [
        "program",
        "program",
        "program",
        "program",
        "other",
    ]


def test_backplot_a_program_file(client, store):
    client.post("/api/machines", json=LATHE_ROW)
    f = upload(client, "Shaft", "O1001.nc", data=PROGRAM).json()
    assert f["kind"] == "program"
    body = client.post("/api/backplot", json={"machine_id": "L-9", "file_id": f["id"]}).json()
    assert body["cut_s"] == pytest.approx(30)
    both = client.post(
        "/api/backplot", json={"machine_id": "L-9", "file_id": f["id"], "program": "G0 X1."}
    )
    assert both.status_code == 422


def test_an_operation_keeps_its_program_until_the_file_is_deleted(client, store):
    client.post("/api/machines", json=LATHE_ROW)
    f = upload(client, "Shaft", "O1001.nc", data=PROGRAM).json()
    op = JOB["operations"][0] | {"program_file_id": f["id"]}
    job = add_job(client, operations=[op])
    assert job["operations"][0]["program_file_id"] == f["id"]
    assert (
        client.get("/api/parts").json()[0]["jobs"][0]["operations"][0]["program_file_id"] == f["id"]
    )
    client.delete(f"/api/files/{f['id']}")
    after = client.get(f"/api/jobs/{job['id']}").json()
    assert after["operations"][0]["program_file_id"] is None
    assert after["operations"][0]["cycle_min"] == 2.5  # the times stay


def test_an_operation_refuses_a_file_that_is_not_a_program(client, store):
    client.post("/api/machines", json=LATHE_ROW)
    pdf = upload(client, "Shaft", "drawing.pdf").json()
    r = client.post(
        "/api/jobs",
        json=JOB | {"operations": [JOB["operations"][0] | {"program_file_id": pdf["id"]}]},
    )
    assert r.status_code == 422 and r.json()["detail"][0]["loc"][-1] == "program_file_id"


# ---- passes, reused line numbers and limits ----
@pytest.mark.parametrize("again", ["X18.7\nX18.3", "G92 X18.7\nG92 X18.3"])
def test_g92_keeps_threading_when_a_line_gives_only_the_next_x(again):
    # three passes of 25 mm (Z5 to Z-20) at 1000 rpm x 1.5 mm = 25 mm/s: 1 s each
    r = run(f"G97 S1000 M3\nG0 X22. Z5.\nG92 X19.2 Z-20. F1.5\n{again}\nM30")
    threads = [m for m in r.moves if m.kind == "thread"]
    assert [m.pts for m in threads] == [[(x, 5), (x, -20)] for x in (19.2, 18.7, 18.3)]
    assert r.cut_s == pytest.approx(3)


def test_g90_keeps_turning_and_forgets_its_box_after_another_move():
    r = run("G97 S1000 M3\nG0 X52. Z2.\nG90 X48. Z-20. F0.2\nX46.\nG0 X60. Z2.\nG90 X44.\nM30")
    along = [m.pts[1] for m in r.moves if m.kind == "cut" and m.pts[0][0] == m.pts[1][0]]
    assert along == [(48, -20), (46, -20)]  # the last G90 has no Z of its own: nothing along Z


def test_a_reused_line_number_means_the_shape_after_the_cycle():
    tool = "G0 X52. Z2.\nG71 U5. R0.5\nG71 P10 Q20 F0.2\nN10 G0 X30.\nN20 G1 Z{z}\nG70 P10 Q20\n"
    r = run("G97 S1000 M3\n" + tool.format(z="-20.") + tool.format(z="-5.") + "M30")
    deepest = {m.line: min(z for _, z in m.pts) for m in r.moves if m.kind == "cut"}
    # lines 4 and 6: the first tool's cycle and its shape, run again by G70; 10 and 12: the second's
    assert (deepest[4], deepest[6], deepest[10], deepest[12]) == (-20, -20, -5, -5)
    assert r.problems == [p for p in r.problems if p.level == "note"]


def test_a_reused_line_number_it_has_to_choose_between_is_said():
    r = run(
        "G97 S1000 M3\nN10 G0 X30.\nN20 G1 Z-5. F0.1\nN10 G0 X40.\nN20 G1 Z-9.\n"
        "G0 X52. Z2.\nG70 P10 Q20\nM30"
    )
    assert any("N10 is in the program 2 times; the one on line 4" in p.text for p in r.problems)


@pytest.mark.parametrize(
    "program, words",
    [
        ("G71 U2. R0.5\nG71 P10 Q20 F0.2\nN10 M8\nN20 M9", "no moves between N10 and N20"),
        ("N10 G0 X30.\nG70 P10 Q20\nN20 G1 Z-5. F0.1", "inside the shape of a G70"),
        ("G76 P010060 Q0 R0.02\nG76 X18. Z-20. P50000 Q1 F1.5", "thousands of passes"),
        ("G75 R0.5\nG75 X40. Z-10. P1.5 Q2000 F0.05", "P must have no decimal point"),
        ("G1 X40. A45. F0.1", "by its angle"),
    ],
)
def test_programs_that_used_to_crash_hang_or_pass_silently(program, words):
    r = run(f"G97 S1000 M3\nG0 X52. Z2.\n{program}\nM30")
    assert not r.complete
    assert any(words in p.text for p in errors(r)), r.problems


def test_corner_radius_on_a_g1_is_said():
    r = run("G97 S1000 M3\nG0 X20. Z0.\nG1 X40. R3. F0.1\nM30")
    assert r.complete and any("corner radius (R)" in p.text for p in r.problems)


def test_tool_and_spindle_on_the_g50_line():
    r = run("G50 S2000 T0303 M3\nG97 S1000\nG0 X50. Z0.\nG1 Z-100. F0.2\nM30")
    assert r.complete and r.cut_s == pytest.approx(30)  # 100 mm at 200 mm/min
    assert [t["tool"] for t in r.tools] == [3]


def test_g50_above_the_machine_top_speed_warns():
    r = run("G50 S6000\nG0 X50. Z0.\nG96 S200 M3\nG1 X0. F0.2\nM30")
    assert any("tops out at 4,000 rpm" in p.text for p in r.problems)


def test_g97_without_s_holds_the_speed_g96_had():
    # 157.08 m/min at diameter 50 is 1000 rpm; 100 mm at 0.2 mm x 1000 rpm = 30 s
    r = run(f"G96 S{50 * math.pi:.6f} M3\nG0 X50. Z0.\nG97\nG1 Z-100. F0.2\nM30")
    assert r.cut_s == pytest.approx(30)


def test_inch_pecks_count_ten_thousandths():
    # X2.0 to X1.5 is 0.25 in deep; P500 is 0.05 in: 5 pecks
    r = run("G20 G97 S1000 M3\nG0 X2. Z-.2\nG75 R.02\nG75 X1.5 Z-.2 P500 F.004\nM30")
    assert sum(m.kind == "cut" for m in r.moves) == 5


def test_byte_order_mark_is_not_part_of_the_program():
    assert run("\ufeff%\nO1\nG97 S1000 M3\nG0 X50. Z0.\nG1 Z-10. F0.1\nM30\n%").complete
