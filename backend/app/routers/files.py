"""Files of a part and revision: list, upload, open, remove (the store is app/files.py)."""

from datetime import datetime
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import select

from .. import files, models, schemas
from .shop import DB

router = APIRouter(prefix="/api/files", tags=["files"])


def _order(f: models.PartFile):
    return (f.rev_key, f.uploaded_at)


@router.get("", response_model=list[schemas.PartFile])
def list_files(db: DB, part: str, revision: str | None = None):
    """A part's files: one revision's when given, else every revision's, newest revision first."""
    q = select(models.PartFile).where(models.PartFile.part_key == files.part_key(part))
    if revision is not None:
        q = q.where(models.PartFile.rev_key == files.rev_key(revision))
    return sorted(db.scalars(q), key=_order, reverse=True)


@router.post("", response_model=schemas.PartFile, status_code=201)
async def upload(
    request: Request,
    db: DB,
    part: str = Query(min_length=1),
    name: str = Query(min_length=1),
    revision: str = "",
):
    """The request body is the file itself, streamed to disk; over 50 MB is refused."""
    if not part.strip():
        raise HTTPException(422, "A file needs the part it belongs to")
    declared = int(request.headers.get("content-length") or 0)
    if declared > files.MAX_BYTES:
        raise HTTPException(413, f"{name} is over {files.MAX_LABEL}, the most one file can be")
    folder = files.FILES_DIR / files.place(part, revision, name).parent
    folder.mkdir(parents=True, exist_ok=True)
    # each upload its own temp file, so two at once never share one
    tmp = folder / f".upload-{uuid4().hex}.part"
    size = 0
    try:
        with tmp.open("wb") as fh:
            async for chunk in request.stream():
                size += len(chunk)
                if size > files.MAX_BYTES:
                    raise HTTPException(
                        413, f"{name} is over {files.MAX_LABEL}, the most one file can be"
                    )
                fh.write(chunk)
        if size == 0:
            raise HTTPException(422, f"{name} is empty")
        # claim the final name by creating it, so a same-name upload at the same moment takes (2)
        while True:
            rel = files.place(part, revision, name)
            try:
                (files.FILES_DIR / rel).open("xb").close()
                break
            except FileExistsError:
                continue
        tmp.replace(files.FILES_DIR / rel)
    finally:
        tmp.unlink(missing_ok=True)

    row = models.PartFile(
        part_key=files.part_key(part),
        rev_key=files.rev_key(revision),
        part=" ".join(part.split()),
        revision=" ".join(revision.split()),
        name=files.safe_name(name),
        kind=files.kind_of(name),
        size=size,
        path=rel.as_posix(),
        uploaded_at=datetime.now().replace(microsecond=0),
    )
    db.add(row)
    db.commit()
    return row


def _get(db: DB, file_id: int) -> models.PartFile:
    row = db.get(models.PartFile, file_id)
    if not row:
        raise HTTPException(404, "No such file")
    return row


@router.get("/{file_id}/content")
def content(db: DB, file_id: int, download: bool = False):
    """The file: a PDF opens in the browser unless download is asked; anything else downloads."""
    row = _get(db, file_id)
    path = files.FILES_DIR / row.path
    if not path.exists():
        raise HTTPException(404, f"{row.name} is listed but missing from the file store")
    inline = row.kind == "pdf" and not download
    return FileResponse(
        path,
        filename=row.name,
        media_type="application/pdf" if row.kind == "pdf" else "application/octet-stream",
        content_disposition_type="inline" if inline else "attachment",
    )


@router.delete("/{file_id}", status_code=204)
def remove(db: DB, file_id: int):
    """Takes the file off the part; a copy already in the backup stays there."""
    row = _get(db, file_id)
    (files.FILES_DIR / row.path).unlink(missing_ok=True)
    for op in db.scalars(
        select(models.Operation).where(models.Operation.program_file_id == file_id)
    ):
        op.program_file_id = None  # the operation keeps its times; it just has no program now
    db.delete(row)
    db.commit()
