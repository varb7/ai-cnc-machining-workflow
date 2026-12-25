"""Daily copy of the database to backend/backups/, keeping the last 14 (PLANNING.md decision log),
and of new files in the file store to backend/backups/files/ (kept for good).

The backend makes the copy itself while it runs: once at start and then once a day. To make one
by hand: `uv run python -m app.backup`. To restore: stop the backend and copy a backup over
shopplan.db.
"""

import asyncio
import logging
import shutil
import sqlite3
from datetime import date, datetime
from pathlib import Path

from .db import DB_PATH
from .files import FILES_DIR

BACKUPS = DB_PATH.parent / "backups"
KEEP = 14
CHECK_EVERY_S = 3600  # an hourly look; a new copy only when the date has changed

log = logging.getLogger("shopplan.backup")


def backup(
    db: Path = DB_PATH, folder: Path = BACKUPS, keep: int = KEEP, today: date | None = None
) -> Path | None:
    """Copy the database to folder/shopplan-YYYY-MM-DD.db unless today's copy exists; prune old."""
    if not db.exists():
        return None
    folder.mkdir(parents=True, exist_ok=True)
    out = folder / f"shopplan-{(today or date.today()).isoformat()}.db"
    if not out.exists():
        # SQLite's own backup is safe while the app is writing; a plain file copy is not
        tmp = out.with_suffix(".tmp")
        src, dst = sqlite3.connect(db), sqlite3.connect(tmp)
        try:
            src.backup(dst)
        finally:
            src.close()
            dst.close()
        tmp.replace(out)
        log.info("database backed up to %s", out)
    for old in sorted(folder.glob("shopplan-*.db"))[:-keep]:
        old.unlink()
    return out


def backup_files(store: Path = FILES_DIR, folder: Path = BACKUPS / "files") -> int:
    """Copies files not yet in the backup; never loses one, so a file taken off a part stays, and
    one replaced under the same name keeps its earlier copy, named with the date it was added."""
    copied = 0
    if not store.exists():
        return copied
    for src in store.rglob("*"):
        if not src.is_file() or src.suffix == ".part":  # .part: an upload still arriving
            continue
        out = folder / src.relative_to(store)
        if out.exists():
            was, now = out.stat(), src.stat()
            # size alone is not enough: a program edited by one digit is as long as before.
            # copies keep the file's time; 2 s allows for the coarse clock of a USB stick
            if was.st_size == now.st_size and abs(was.st_mtime - now.st_mtime) <= 2:
                continue
            stamp = f"{datetime.fromtimestamp(was.st_mtime):%Y-%m-%d %H%M%S}"
            out.replace(out.with_name(f"{out.stem} (added {stamp}){out.suffix}"))
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, out)
        copied += 1
    if copied:
        log.info("%d new files backed up to %s", copied, folder)
    return copied


async def daily():
    """Runs beside the app; a failed copy is logged and tried again the next hour."""
    while True:
        try:
            await asyncio.to_thread(backup)
        except Exception:
            log.exception("database backup failed")
        try:
            await asyncio.to_thread(backup_files)
        except Exception:
            log.exception("file backup failed")
        await asyncio.sleep(CHECK_EVERY_S)


if __name__ == "__main__":
    print(backup() or f"No database at {DB_PATH}")
    print(f"{backup_files()} new files copied")
