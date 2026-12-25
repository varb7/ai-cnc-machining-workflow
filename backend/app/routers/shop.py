from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..db import get_db

DB = Annotated[Session, Depends(get_db)]
router = APIRouter(prefix="/api", tags=["shop"])


def _get(db: Session, model, key, what: str):
    row = db.get(model, key)
    if row is None:
        raise HTTPException(404, f"{what} {key} not found")
    return row


def _save(db: Session, row):
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


# ---- machines ----
@router.get("/machines", response_model=list[schemas.Machine])
def list_machines(db: DB):
    return db.scalars(select(models.Machine).order_by(models.Machine.id)).all()


@router.get("/machines/{machine_id}", response_model=schemas.Machine)
def get_machine(machine_id: str, db: DB):
    return _get(db, models.Machine, machine_id, "Machine")


@router.post("/machines", response_model=schemas.Machine, status_code=201)
def create_machine(body: schemas.Machine, db: DB):
    if db.get(models.Machine, body.id):
        raise HTTPException(409, f"Machine {body.id} already exists")
    return _save(db, models.Machine(**body.model_dump()))


@router.put("/machines/{machine_id}", response_model=schemas.Machine)
def update_machine(machine_id: str, body: schemas.MachineFields, db: DB):
    row = _get(db, models.Machine, machine_id, "Machine")
    for k, v in body.model_dump().items():
        setattr(row, k, v)
    return _save(db, row)


@router.delete("/machines/{machine_id}", status_code=204)
def delete_machine(machine_id: str, db: DB):
    row = _get(db, models.Machine, machine_id, "Machine")
    job_no = db.scalar(
        select(models.Job.job_no)
        .join(models.Operation)
        .where(models.Operation.machine_id == machine_id)
        .limit(1)
    )
    if job_no:
        raise HTTPException(
            409, f"{machine_id} is used by job {job_no}, so it cannot be deleted. Mark it inactive."
        )
    if db.scalar(select(models.TimeLog.id).where(models.TimeLog.machine_id == machine_id)):
        raise HTTPException(
            409, f"{machine_id} has time logged on it, so it cannot be deleted. Mark it inactive."
        )
    db.delete(row)
    db.commit()
    return Response(status_code=204)


# ---- operators ----
@router.get("/operators", response_model=list[schemas.Operator])
def list_operators(db: DB):
    return db.scalars(select(models.Operator).order_by(models.Operator.id)).all()


@router.get("/operators/{operator_id}", response_model=schemas.Operator)
def get_operator(operator_id: int, db: DB):
    return _get(db, models.Operator, operator_id, "Operator")


@router.post("/operators", response_model=schemas.Operator, status_code=201)
def create_operator(body: schemas.OperatorFields, db: DB):
    return _save(db, models.Operator(**body.model_dump()))


@router.put("/operators/{operator_id}", response_model=schemas.Operator)
def update_operator(operator_id: int, body: schemas.OperatorFields, db: DB):
    row = _get(db, models.Operator, operator_id, "Operator")
    for k, v in body.model_dump().items():
        setattr(row, k, v)
    return _save(db, row)


@router.delete("/operators/{operator_id}", status_code=204)
def delete_operator(operator_id: int, db: DB):
    row = _get(db, models.Operator, operator_id, "Operator")
    if db.scalar(select(models.TimeLog.id).where(models.TimeLog.operator_id == operator_id)):
        raise HTTPException(
            409, f"{row.name} has time logged on the floor, so cannot be deleted. Mark inactive."
        )
    db.delete(row)
    db.commit()
    return Response(status_code=204)


# ---- tools ----
@router.get("/tools", response_model=list[schemas.Tool])
def list_tools(db: DB):
    return db.scalars(select(models.Tool).order_by(models.Tool.id)).all()


@router.get("/tools/{tool_id}", response_model=schemas.Tool)
def get_tool(tool_id: str, db: DB):
    return _get(db, models.Tool, tool_id, "Tool")


@router.post("/tools", response_model=schemas.Tool, status_code=201)
def create_tool(body: schemas.Tool, db: DB):
    if db.get(models.Tool, body.id):
        raise HTTPException(409, f"Tool {body.id} already exists")
    return _save(db, models.Tool(**body.model_dump()))


@router.put("/tools/{tool_id}", response_model=schemas.Tool)
def update_tool(tool_id: str, body: schemas.ToolFields, db: DB):
    row = _get(db, models.Tool, tool_id, "Tool")
    for k, v in body.model_dump().items():
        setattr(row, k, v)
    return _save(db, row)


@router.delete("/tools/{tool_id}", status_code=204)
def delete_tool(tool_id: str, db: DB):
    db.delete(_get(db, models.Tool, tool_id, "Tool"))
    db.commit()
    return Response(status_code=204)


# ---- sample shop marker ----
@router.get("/sample")
def is_sample(db: DB):
    """True while the made-up sample shop from app.seed is loaded and not yet declared real."""
    return {"sample": db.get(models.AppFlag, "sample_shop") is not None}


@router.delete("/sample", status_code=204)
def clear_sample(db: DB):
    """The planner says this is now their real shop; only the label goes, no data is deleted."""
    if flag := db.get(models.AppFlag, "sample_shop"):
        db.delete(flag)
        db.commit()
    return Response(status_code=204)


# ---- shop calendar (a single row) ----
@router.get("/calendar", response_model=schemas.Calendar)
def get_calendar(db: DB):
    row = db.get(models.ShopCalendar, 1)
    if row is None:
        raise HTTPException(404, "Shop calendar not set yet")
    return row


@router.put("/calendar", response_model=schemas.Calendar)
def put_calendar(body: schemas.Calendar, db: DB):
    row = db.get(models.ShopCalendar, 1) or models.ShopCalendar(id=1)
    for k, v in body.model_dump().items():
        setattr(row, k, v)
    return _save(db, row)
