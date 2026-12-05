"""Daily backup: one copy a day, a real copy of the data, the last 14 kept."""

import sqlite3
from datetime import date, timedelta

from app.backup import backup


def make_db(path):
    con = sqlite3.connect(path)
    con.execute("create table jobs (job_no text)")
    con.execute("insert into jobs values ('J-1')")
    con.commit()
    con.close()


def test_copies_once_a_day(tmp_path):
    db, folder = tmp_path / "shopplan.db", tmp_path / "backups"
    make_db(db)
    out = backup(db, folder, today=date(2027, 1, 4))
    assert out.name == "shopplan-2027-01-04.db"
    con = sqlite3.connect(out)
    assert con.execute("select job_no from jobs").fetchall() == [("J-1",)]
    con.close()

    stamp = out.stat().st_mtime_ns
    assert backup(db, folder, today=date(2027, 1, 4)) == out  # same day: left alone
    assert out.stat().st_mtime_ns == stamp
    assert [p.name for p in folder.iterdir()] == [out.name]  # no temp file left behind


def test_keeps_the_last_14(tmp_path):
    db, folder = tmp_path / "shopplan.db", tmp_path / "backups"
    make_db(db)
    first = date(2027, 1, 1)
    for i in range(20):
        backup(db, folder, today=first + timedelta(days=i))
    names = sorted(p.name for p in folder.iterdir())
    assert len(names) == 14
    assert names[0] == "shopplan-2027-01-07.db" and names[-1] == "shopplan-2027-01-20.db"


def test_no_database_yet(tmp_path):
    assert backup(tmp_path / "missing.db", tmp_path / "backups") is None
    assert not (tmp_path / "backups").exists()
