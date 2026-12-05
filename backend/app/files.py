"""The file store: drawings, STEP and other files of a part, on disk by part and revision.

A file belongs to a part and its revision, not to one job, so a repeat order sees the same
drawings; a new revision starts empty. On disk: files/<part>/<revision>/<file name>, readable
without the app. The daily backup copies new files beside the database copies.
"""

import re
from pathlib import Path

from .db import DB_PATH

FILES_DIR = DB_PATH.parent / "files"
MAX_BYTES = 50 * 1024 * 1024
MAX_LABEL = "50 MB"

# what the app can show; anything else downloads. Programs: the usual G-code extensions, or a bare O1234
KINDS = {".step": "step", ".stp": "step", ".iges": "iges", ".igs": "iges", ".pdf": "pdf"}
KINDS |= dict.fromkeys([".nc", ".tap", ".min", ".eia", ".cnc", ".ngc", ".ptp", ".mpf"], "program")


def part_key(part: str) -> str:
    """The same part however it was typed: case and spacing ignored."""
    return " ".join(part.split()).lower()


def rev_key(revision: str) -> str:
    return " ".join(revision.split()).upper()


def kind_of(name: str) -> str:
    if re.fullmatch(r"O\d{1,5}", Path(name).stem, re.IGNORECASE) and Path(name).suffix.lower() in (
        "",
        ".txt",
    ):
        return "program"
    return KINDS.get(Path(name).suffix.lower(), "other")


# names Windows keeps for devices, with or without an extension
RESERVED = {"CON", "PRN", "AUX", "NUL", *(f"{d}{i}" for d in ("COM", "LPT") for i in range(1, 10))}


def _folder(text: str, empty: str) -> str:
    """A folder name that Windows accepts and a person can still read."""
    clean = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "-", " ".join(text.split())).strip(" .-")
    clean = clean[:60].rstrip(" .")
    if clean.split(".")[0].strip().upper() in RESERVED:
        clean += "_"
    return clean or empty


def safe_name(name: str) -> str:
    """The upload's own name without any folders, safe to write on Windows."""
    base = re.split(r"[\\/]", name)[-1]
    stem, suffix = Path(base).stem, Path(base).suffix
    return _folder(stem, "file") + re.sub(r"[^A-Za-z0-9.]", "", suffix)[:10]


def place(part: str, revision: str, name: str, root: Path | None = None) -> Path:
    """Where a new upload goes, relative to the store; a name already there gets (2), (3)..."""
    root = root or FILES_DIR
    folder = Path(_folder(part, "part")) / _folder(revision, "no revision")
    name = safe_name(name)
    stem, suffix = Path(name).stem, Path(name).suffix
    rel, n = folder / name, 1
    while (root / rel).exists():
        n += 1
        rel = folder / f"{stem} ({n}){suffix}"
    return rel
