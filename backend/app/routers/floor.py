"""Floor log: setups and runs as they happen on the machines, and the board that shows them."""

from datetime import date, datetime, timedelta

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..services.progress import progress
from ..services.scheduler import plan
from .jobs import WITH_LOGS
from .shop import DB, _get, _save

router = APIRouter(prefix="/api", tags=["floor"])


def now() -> datetime:
    """The shop's local time to the second; tests replace it."""
    return datetime.now().replace(microsecond=0)


def _out(log: models.TimeLog) -> schemas.TimeLog:
    op = log.operation
    job = op.job
    return schemas.TimeLog(
        id=log.id,
        operation_id=op.id,
        machine_id=log.machine_id,
        job_id=job.id,
        job_no=job.job_no,
        seq=op.seq,
        op_name=op.name,
        operator_id=log.operator_id,
        operator=log.operator.name,
        kind=log.kind,
        start=log.start,
        end=log.end,
        good=log.good,
        scrap=log.scrap,
        note=log.note,
    )


def _open_on(db: Session, machine_id: str, but: int | None = None) -> models.TimeLog | None:
    q = select(models.TimeLog).where(
        models.TimeLog.machine_id == machine_id, models.TimeLog.end.is_(None)
    )
    if but is not None:
        q = q.where(models.TimeLog.id != but)
    return db.scalars(q).first()


def _busy(log: models.TimeLog) -> HTTPException:
    op = log.operation
    what = "setting up" if log.kind == "setup" else "running"
    return HTTPException(
        409,
        f"{log.machine_id} is already {what} {op.job.job_no} OP{(op.seq + 1) * 10}; stop that first",
    )


def _operator(db: Session, operator_id: int) -> models.Operator:
    row = db.get(models.Operator, operator_id)
    if row is None:
        raise HTTPException(422, [{"loc": ["body", "operator_id"], "msg": "Pick an operator"}])
    return row


def _check_times(start: datetime, end: datetime | None, t: datetime):
    if start > t or (end is not None and end > t):
        raise HTTPException(422, "Times cannot be in the future")
    if end is not None and end <= start:
        raise HTTPException(422, "The end must be after the start")


def _check_free(
    db: Session, machine_id: str, start: datetime, end: datetime, but: int | None = None
):
    """A machine does one thing at a time: hours logged twice would spoil the actual times.
    A minute of overlap is let through, as the correction form works in whole minutes."""
    slack = timedelta(minutes=1)
    q = select(models.TimeLog).where(
        models.TimeLog.machine_id == machine_id,
        models.TimeLog.start < end - slack,
        models.TimeLog.end.is_(None) | (models.TimeLog.end > start + slack),
    )
    if but is not None:
        q = q.where(models.TimeLog.id != but)
    if log := db.scalars(q.order_by(models.TimeLog.start)).first():
        op = log.operation
        until = f"to {log.end:%d %b %H:%M}" if log.end else "and is still going"
        raise HTTPException(
            409,
            f"{machine_id} already has {op.job.job_no} OP{(op.seq + 1) * 10} logged from "
            f"{log.start:%d %b %H:%M} {until}; the times overlap",
        )


def _since(log: models.TimeLog) -> datetime:
    """When an unbroken run began: back through the entries that Log count closed."""
    ended = {
        lg.end: lg.start
        for lg in log.operation.logs
        if lg.end
        and (lg.kind, lg.machine_id, lg.operator_id) == ("run", log.machine_id, log.operator_id)
    }
    start = log.start
    while log.kind == "run" and start in ended:
        start = ended[start]
    return start


# ---- the board ----
@router.get("/floor", response_model=schemas.Floor)
def floor(db: DB):
    """Every active machine: what is on it now, and its open operations in planned order."""
    t = now()
    machines = db.scalars(select(models.Machine).order_by(models.Machine.id)).all()
    jobs = db.scalars(select(models.Job).where(~models.Job.closed).options(WITH_LOGS)).all()
    calendar = db.get(models.ShopCalendar, 1)
    planned = {}
    if calendar is not None:
        for p in plan(jobs, machines, calendar, t.replace(second=0)).operations:
            planned[p.operation_id] = p

    board = []
    for m in (m for m in machines if m.active):
        ops = []
        for job in jobs:
            for op in job.operations:
                if op.machine_id != m.id or op.status == "done":
                    continue
                pr = progress(op, job.quantity, t)
                p = planned.get(op.id)
                ops.append(
                    schemas.FloorOp(
                        operation_id=op.id,
                        job_id=job.id,
                        job_no=job.job_no,
                        part=job.part,
                        seq=op.seq,
                        name=op.name,
                        status=op.status,
                        quantity=job.quantity,
                        good=pr.good,
                        scrap=pr.scrap,
                        left=pr.parts_left,
                        setup_min=op.setup_min,
                        cycle_min=op.cycle_min,
                        actual_setup_min=pr.actual_setup_min,
                        actual_cycle_min=pr.actual_cycle_min,
                        planned_start=p.start if p else None,
                        planned_end=p.end if p else None,
                    )
                )
        # running first, then by planned start; operations the plan could not place go last
        ops.sort(key=lambda o: (o.status != "running", o.planned_start or datetime.max))
        current = _open_on(db, m.id)
        last = db.scalars(
            select(models.TimeLog)
            .where(models.TimeLog.machine_id == m.id)
            .order_by(models.TimeLog.start.desc())
        ).first()
        board.append(
            schemas.FloorMachine(
                id=m.id,
                name=m.name,
                type=m.type,
                operator_id=last.operator_id if last else None,
                current=_out(current) if current else None,
                since=_since(current) if current else None,
                ops=ops,
            )
        )
    return schemas.Floor(now=t, machines=board)


# ---- time log entries ----
@router.get("/timelogs", response_model=list[schemas.TimeLog])
def list_logs(db: DB, day: date | None = None):
    """Entries that touch one day (default today), oldest first; one still in progress counts too."""
    d = day or now().date()
    start = datetime.combine(d, datetime.min.time())
    end = start + timedelta(days=1)
    rows = db.scalars(
        select(models.TimeLog)
        .where(
            models.TimeLog.start < end,
            models.TimeLog.end.is_(None) | (models.TimeLog.end > start),
        )
        .order_by(models.TimeLog.start)
    )
    return [_out(r) for r in rows]


@router.post("/timelogs", response_model=schemas.TimeLog, status_code=201)
def start_log(body: schemas.TimeLogStart, db: DB):
    """Start a setup or run now; with a start time (and end) it adds an entry that was forgotten."""
    op = _get(db, models.Operation, body.operation_id, "Operation")
    if op.job.closed:
        raise HTTPException(409, f"{op.job.job_no} is closed")
    if op.status == "done":
        raise HTTPException(409, f"OP{(op.seq + 1) * 10} of {op.job.job_no} is already done")
    _operator(db, body.operator_id)
    t = now()
    start = body.start or t
    _check_times(start, body.end, t)
    if body.end is None and (busy := _open_on(db, op.machine_id)):
        raise _busy(busy)
    if body.start is not None:
        _check_free(db, op.machine_id, start, body.end or t)
    log = models.TimeLog(
        operation=op,
        machine_id=op.machine_id,
        operator_id=body.operator_id,
        kind=body.kind,
        start=start,
        end=body.end,
        good=body.good,
        scrap=body.scrap,
        note=body.note,
    )
    if op.status == "waiting":
        op.status = "running"
    return _out(_save(db, log))


@router.post("/timelogs/{log_id}/stop", response_model=schemas.TimeLog)
def stop_log(log_id: int, body: schemas.TimeLogStop, db: DB):
    log = _get(db, models.TimeLog, log_id, "Entry")
    if log.end is not None:
        raise HTTPException(409, "This entry has already stopped")
    log.end = max(now(), log.start + timedelta(seconds=1))
    log.good, log.scrap, log.note = body.good, body.scrap, body.note
    return _out(_save(db, log))


@router.post("/timelogs/{log_id}/count", response_model=schemas.TimeLog, status_code=201)
def count_log(log_id: int, body: schemas.TimeLogCount, db: DB):
    """Count the parts so far without stopping: this entry ends here and a new one carries on."""
    log = _get(db, models.TimeLog, log_id, "Entry")
    if log.end is not None:
        raise HTTPException(409, "This entry has already stopped or been counted")
    if log.kind != "run":
        raise HTTPException(409, "Parts are counted on a run, not on a setup")
    log.end = max(now(), log.start + timedelta(seconds=1))
    log.good, log.scrap, log.note = body.good, body.scrap, body.note
    carry_on = models.TimeLog(
        operation=log.operation,
        machine_id=log.machine_id,
        operator_id=log.operator_id,
        kind="run",
        start=log.end,
    )
    return _out(_save(db, carry_on))  # one commit: never stopped without carrying on


@router.put("/timelogs/{log_id}", response_model=schemas.TimeLog)
def update_log(log_id: int, body: schemas.TimeLogFields, db: DB):
    """The supervisor corrects an entry: who, what, when and how many."""
    log = _get(db, models.TimeLog, log_id, "Entry")
    _operator(db, body.operator_id)
    _check_times(body.start, body.end, now())
    if body.end is None and (busy := _open_on(db, log.machine_id, but=log.id)):
        raise _busy(busy)
    if (body.start, body.end) != (log.start, log.end):
        _check_free(db, log.machine_id, body.start, body.end or now(), but=log.id)
    for k, v in body.model_dump().items():
        setattr(log, k, v)
    return _out(_save(db, log))


@router.delete("/timelogs/{log_id}", status_code=204)
def delete_log(log_id: int, db: DB):
    log = _get(db, models.TimeLog, log_id, "Entry")
    op = log.operation
    op.logs.remove(log)  # deletes it (delete-orphan)
    if not op.logs and op.status == "running":
        op.status = "waiting"  # started by mistake: the plan must not hold the machine for it
    db.commit()
    return Response(status_code=204)


# ---- operation status, one tap from the floor ----
@router.put("/operations/{operation_id}/status", response_model=schemas.OpStatus)
def set_status(operation_id: int, body: schemas.OpStatus, db: DB):
    op = _get(db, models.Operation, operation_id, "Operation")
    if body.status != "running" and any(lg.end is None for lg in op.logs):
        raise HTTPException(409, "Stop the setup or run on this operation first")
    op.status = body.status
    db.commit()
    return body
