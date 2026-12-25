import os

from app import backup, files
from tests.test_jobs import add_job
from tests.test_shop import LATHE


def upload(client, part, name, data=b"ISO-10303-21;", revision=""):
    return client.post(
        "/api/files", params={"part": part, "revision": revision, "name": name}, content=data
    )


def test_upload_lands_on_disk_by_part_and_revision(client, store):
    r = upload(client, "Bonnet bush", "BB-100 rev B.STEP", revision="B")
    assert r.status_code == 201, r.text
    f = r.json()
    assert (f["kind"], f["size"], f["revision"]) == ("step", 13, "B")
    assert (store / "Bonnet bush" / "B" / "BB-100 rev B.STEP").read_bytes() == b"ISO-10303-21;"


def test_files_belong_to_the_part_however_it_is_typed(client, store):
    upload(client, "Bonnet bush", "a.pdf", revision="B")
    upload(client, "bonnet  BUSH", "b.igs", revision="b")
    upload(client, "Bonnet bush", "c.stp", revision="C")
    upload(client, "Gear blank", "d.pdf")
    every = client.get("/api/files", params={"part": "BONNET BUSH"}).json()
    assert every[0]["name"] == "c.stp"  # newest revision first
    assert sorted(f["name"] for f in every) == ["a.pdf", "b.igs", "c.stp"]
    rev_b = client.get("/api/files", params={"part": "bonnet bush", "revision": "B"}).json()
    assert sorted(f["kind"] for f in rev_b) == ["iges", "pdf"]


def test_same_name_twice_keeps_both(client, store):
    upload(client, "Pin", "pin.pdf", data=b"one")
    upload(client, "Pin", "pin.pdf", data=b"two")
    assert {p.name for p in (store / "Pin" / "no revision").iterdir()} == {"pin.pdf", "pin (2).pdf"}


def test_names_cannot_climb_out_of_the_store(client, store):
    f = upload(client, "../../etc", "..\\..\\evil.pdf").json()
    assert f["name"] == "evil.pdf"
    assert all(store in p.parents for p in store.rglob("*"))


def test_too_big_or_empty_is_refused(client, store, monkeypatch):
    monkeypatch.setattr(files, "MAX_BYTES", 10)
    r = upload(client, "Pin", "big.step", data=b"x" * 11)
    assert r.status_code == 413 and "big.step is over 50 MB" in r.json()["detail"]
    assert upload(client, "Pin", "nothing.pdf", data=b"").status_code == 422
    assert not [p for p in store.rglob("*") if p.is_file()]  # nothing half-written left


def test_pdf_opens_in_the_browser_and_others_download(client, store):
    pdf = upload(client, "Pin", "drawing.pdf", data=b"%PDF-1.4").json()
    step = upload(client, "Pin", "pin.step").json()
    r = client.get(f"/api/files/{pdf['id']}/content")
    assert r.content == b"%PDF-1.4" and r.headers["content-disposition"].startswith("inline")
    assert r.headers["content-type"] == "application/pdf"
    down = client.get(f"/api/files/{pdf['id']}/content", params={"download": True})
    assert down.headers["content-disposition"].startswith("attachment")
    r = client.get(f"/api/files/{step['id']}/content")
    assert r.headers["content-disposition"].startswith("attachment")


def test_remove_takes_it_off_the_part_and_the_disk(client, store):
    f = upload(client, "Pin", "pin.step").json()
    assert client.delete(f"/api/files/{f['id']}").status_code == 204
    assert client.get("/api/files", params={"part": "Pin"}).json() == []
    assert not (store / "Pin" / "no revision" / "pin.step").exists()
    assert client.get(f"/api/files/{f['id']}/content").status_code == 404


def test_parts_search_carries_the_files(client, store):
    client.post("/api/machines", json=LATHE)
    add_job(client, part="Bonnet Bush", revision="B")
    upload(client, "bonnet bush", "bb.step", revision="B")
    parts = client.get("/api/parts").json()
    assert [f["name"] for f in parts[0]["files"]] == ["bb.step"]


def test_backup_copies_new_files_and_keeps_removed_ones(client, store, tmp_path):
    f = upload(client, "Pin", "pin.step").json()
    out = tmp_path / "backups" / "files"
    assert backup.backup_files(store, out) == 1
    assert backup.backup_files(store, out) == 0  # already there
    client.delete(f"/api/files/{f['id']}")
    assert (out / "Pin" / "no revision" / "pin.step").exists()


def test_windows_device_names_get_a_suffix(client, store):
    assert upload(client, "AUX", "con.step", revision="nul").status_code == 201
    assert (store / "AUX_" / "nul_" / "con_.step").exists()
    assert files.safe_name("lpt1.tar.pdf") == "lpt1.tar_.pdf"
    assert files.safe_name("COM10.step") == "COM10.step"  # only COM1-9 are kept by Windows


def test_backup_keeps_both_versions_of_a_program_replaced_under_its_name(client, store, tmp_path):
    """One digit changed: same name, same length. The backup must hold the new one and the old."""
    out = tmp_path / "backups" / "files"
    f = upload(client, "Pin", "O1.nc", data=b"G1 Z-30.").json()
    old = store / "Pin" / "no revision" / "O1.nc"
    os.utime(old, (1_800_000_000, 1_800_000_000))
    backup.backup_files(store, out)
    client.delete(f"/api/files/{f['id']}")
    upload(client, "Pin", "O1.nc", data=b"G1 Z-80.")
    assert backup.backup_files(store, out) == 1
    folder = out / "Pin" / "no revision"
    assert (folder / "O1.nc").read_bytes() == b"G1 Z-80."
    assert [p.read_bytes() for p in folder.glob("O1 (added *).nc")] == [b"G1 Z-30."]
