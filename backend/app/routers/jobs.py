from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models, schemas
from .shop import DB, _get, _save

router = APIRouter(prefix="/api", tags=["jobs"])


@router.get("/jobs", response_model=list[schemas.Job])
def list_jobs(db: DB):
    """Open jobs first, in priority order, then closed ones."""
    return db.scalars(select(models.Job).order_by(models.Job.closed, models.Job.rank)).all()


# fixed paths come before /jobs/{job_id}, which would otherwise try to read "order" as an id
@router.put("/jobs/order", status_code=204)
def reorder_jobs(ids: list[int], db: DB):
    """The planner dragged the list: ids in their new priority order, most urgent first."""
    jobs = {j.id: j for j in db.scalars(select(models.Job).where(models.Job.id.in_(ids)))}
    if len(jobs) != len(set(ids)) or len(ids) != len(set(ids)):
        raise HTTPException(422, "The list of jobs to reorder is out of date; reload the page")
    for rank, job_id in enumerate(ids):
        jobs[job_id].rank = rank
    db.commit()
    return Response(status_code=204)


@router.delete("/jobs/sample", status_code=204)
def delete_sample_jobs(db: DB):
    """Removes the made-up jobs from app.seed; jobs the planner entered stay."""
    for job in db.scalars(select(models.Job).where(models.Job.sample)):
        db.delete(job)
    db.commit()
    return Response(status_code=204)


@router.get("/jobs/{job_id}", response_model=schemas.Job)
def get_job(job_id: int, db: DB):
    return _get(db, models.Job, job_id, "Job")


@router.post("/jobs", response_model=schemas.Job, status_code=201)
def create_job(body: schemas.JobFields, db: DB):
    last = db.scalar(select(func.max(models.Job.rank)))
    row = models.Job(rank=0 if last is None else last + 1)  # a new job goes to the bottom
    return _save(db, _apply(db, row, body))


@router.put("/jobs/{job_id}", response_model=schemas.Job)
def update_job(job_id: int, body: schemas.JobFields, db: DB):
    return _save(db, _apply(db, _get(db, models.Job, job_id, "Job"), body))


@router.delete("/jobs/{job_id}", status_code=204)
def delete_job(job_id: int, db: DB):
    job = _get(db, models.Job, job_id, "Job")
    if any(op.logs for op in job.operations):
        raise HTTPException(
            409, f"{job.job_no} has time logged on the floor, so it cannot be deleted. Close it."
        )
    db.delete(job)
    db.commit()
    return Response(status_code=204)


def _apply(db: Session, row: models.Job, body: schemas.JobFields) -> models.Job:
    """Copies the body onto the job; operations keep their ids so later time logs stay attached."""
    clash = db.scalar(select(models.Job).where(models.Job.job_no == body.job_no))
    if clash is not None and clash is not row:
        msg = f"{body.job_no} is already used by another job"
        raise HTTPException(409, [{"loc": ["body", "job_no"], "msg": msg}])
    unknown = [
        {
            "loc": ["body", "operations", i, "machine_id"],
            "msg": f"{o.machine_id} is not in the shop",
        }
        for i, o in enumerate(body.operations)
        if db.get(models.Machine, o.machine_id) is None
    ] + [
        {
            "loc": ["body", "operations", i, "program_file_id"],
            "msg": "is not a program file in the file store; choose it again",
        }
        for i, o in enumerate(body.operations)
        if o.program_file_id is not None
        and getattr(db.get(models.PartFile, o.program_file_id), "kind", None) != "program"
    ]
    if unknown:
        raise HTTPException(422, unknown)

    for k, v in body.model_dump(exclude={"operations"}).items():
        setattr(row, k, v)
    old = {op.id: op for op in row.operations}
    kept = {o.id for o in body.operations}
    logged = [op for op in row.operations if op.id not in kept and op.logs]
    if logged:
        no = f"OP{(logged[0].seq + 1) * 10}"
        raise HTTPException(422, f"{no} has time logged on the floor, so it cannot be removed")
    ops = []
    for seq, o in enumerate(body.operations):
        op = old.get(o.id) or models.Operation()
        for k, v in o.model_dump(exclude={"id"}).items():
            setattr(op, k, v)
        op.seq = seq
        ops.append(op)
    row.operations = ops  # operations left out of the body are deleted (delete-orphan)
    return row
