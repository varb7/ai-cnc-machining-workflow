from dataclasses import asdict
from datetime import datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from .. import models, schemas
from ..services.scheduler import plan
from .jobs import WITH_LOGS
from .shop import DB

router = APIRouter(prefix="/api", tags=["schedule"])


@router.get("/schedule", response_model=schemas.Schedule)
def get_schedule(db: DB):
    """Worked out fresh on every request, so it always reflects the latest jobs and calendar."""
    calendar = db.get(models.ShopCalendar, 1)
    if calendar is None:
        raise HTTPException(404, "Set the shop calendar first, on the Shop tab")
    jobs = db.scalars(select(models.Job).where(~models.Job.closed).options(WITH_LOGS)).all()
    machines = db.scalars(select(models.Machine)).all()
    now = datetime.now().replace(second=0, microsecond=0)
    return asdict(plan(jobs, machines, calendar, now))
