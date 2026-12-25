"""Part history: every job of a part, with the times it really took, to quote repeats from."""

from datetime import date, datetime

from fastapi import APIRouter, Query
from sqlalchemy import select

from .. import files, models, schemas
from ..services.progress import progress
from .jobs import WITH_LOGS
from .shop import DB

router = APIRouter(prefix="/api", tags=["parts"])

SIZE_TOLERANCE = 0.2  # "rough size": within 20% either way


def _near(value: float | None, wanted: float | None) -> bool:
    return wanted is None or (value is not None and abs(value - wanted) <= wanted * SIZE_TOLERANCE)


def _matches(job: models.Job, words: list[str]) -> bool:
    text = f"{job.job_no} {job.part} {job.revision} {job.customer} {job.material}".lower()
    return all(w in text for w in words)


def _job(job: models.Job, now: datetime) -> schemas.PartJob:
    ops, scrap = [], 0
    for op in job.operations:
        pr = progress(op, job.quantity, now)
        scrap += pr.scrap
        ops.append(
            schemas.PartOp(
                seq=op.seq,
                name=op.name,
                machine_id=op.machine_id,
                setup_min=op.setup_min,
                cycle_min=op.cycle_min,
                transfer_qty=op.transfer_qty,
                program_file_id=op.program_file_id,
                actual_setup_min=pr.actual_setup_min,
                actual_cycle_min=pr.actual_cycle_min,
            )
        )
    ends = [lg.end or lg.start for op in job.operations for lg in op.logs]
    last = job.operations[-1] if job.operations else None
    return schemas.PartJob(
        job_id=job.id,
        job_no=job.job_no,
        customer=job.customer,
        revision=job.revision,
        material=job.material,
        quantity=job.quantity,
        due_date=job.due_date,
        closed=job.closed,
        sample=job.sample,
        good=progress(last, job.quantity, now).good if last else 0,
        scrap=scrap,
        last_logged=max(ends) if ends else None,
        operations=ops,
    )


@router.get("/parts", response_model=list[schemas.Part])
def search_parts(
    db: DB,
    q: str = "",
    dia: float | None = Query(None, gt=0),
    length: float | None = Query(None, gt=0),
):
    """Parts whose jobs match every word of q (part, job no., customer, material, revision) and,
    when given, the rough size; the part most recently on a machine first."""
    words = q.lower().split()
    now = datetime.now()
    groups: dict[str, list[models.Job]] = {}
    for job in db.scalars(select(models.Job).options(WITH_LOGS)):
        if _matches(job, words) and _near(job.dia_mm, dia) and _near(job.length_mm, length):
            groups.setdefault(files.part_key(job.part), []).append(job)

    def when(j: schemas.PartJob):  # last time it was on a machine, else when it was due
        return j.last_logged or datetime.combine(j.due_date, datetime.min.time())

    stored: dict[str, list[models.PartFile]] = {}
    if groups:
        q = select(models.PartFile).where(models.PartFile.part_key.in_(groups))
        for f in sorted(db.scalars(q), key=lambda f: (f.rev_key, f.uploaded_at), reverse=True):
            stored.setdefault(f.part_key, []).append(f)

    parts = []
    for key, jobs in groups.items():
        rows = sorted((_job(j, now) for j in jobs), key=when, reverse=True)
        newest = sorted(jobs, key=lambda j: j.due_date or date.min, reverse=True)
        sized = next((j for j in newest if j.dia_mm or j.length_mm), None)
        parts.append(
            schemas.Part(
                part=newest[0].part,
                dia_mm=sized.dia_mm if sized else None,
                length_mm=sized.length_mm if sized else None,
                jobs=rows,
                files=stored.get(key, []),
            )
        )

    # parts last on a machine first, most recent at the top; parts never run after them, by due date
    def recency(p: schemas.Part):
        logged = [j.last_logged for j in p.jobs if j.last_logged]
        return (1, max(logged)) if logged else (0, when(p.jobs[0]))

    parts.sort(key=recency, reverse=True)
    return parts
