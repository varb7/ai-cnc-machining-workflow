from datetime import date

from sqlalchemy import JSON, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Machine(Base):
    __tablename__ = "machines"
    id: Mapped[str] = mapped_column(String(20), primary_key=True)  # shop's own code, e.g. "L-2"
    name: Mapped[str]
    type: Mapped[str]  # lathe | vmc | hmc
    # nested specs stored as JSON, same shape as the machine record in PLANNING.md
    controller: Mapped[dict] = mapped_column(JSON)
    envelope: Mapped[dict] = mapped_column(JSON)
    spindle: Mapped[dict] = mapped_column(JSON)
    tooling: Mapped[dict] = mapped_column(JSON)  # turret (lathe) or magazine (mill)
    options: Mapped[list] = mapped_column(JSON)
    active: Mapped[bool] = mapped_column(default=True)


class Operator(Base):
    __tablename__ = "operators"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    shift: Mapped[int]
    setup_types: Mapped[list] = mapped_column(JSON)  # machine types they can set up
    active: Mapped[bool] = mapped_column(default=True)


class AppFlag(Base):
    """Small key/value markers, e.g. 'sample_shop' while the made-up sample data is loaded."""

    __tablename__ = "app_flags"
    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str]


class ShopCalendar(Base):
    """One row (id 1): the whole shop works one calendar."""

    __tablename__ = "shop_calendar"
    id: Mapped[int] = mapped_column(primary_key=True)
    shifts_per_day: Mapped[int]
    first_shift_start: Mapped[str]  # "HH:MM"
    hours_per_shift: Mapped[float]
    efficiency_pct: Mapped[int]
    working_days: Mapped[list] = mapped_column(JSON)  # ["mon", ...]
    machines_per_operator: Mapped[int]


class Job(Base):
    """A customer order for one part, worked through its operations in order."""

    __tablename__ = "jobs"
    id: Mapped[int] = mapped_column(primary_key=True)
    job_no: Mapped[str] = mapped_column(String(30), unique=True)
    customer: Mapped[str]
    part: Mapped[str]
    revision: Mapped[str] = mapped_column(default="")
    quantity: Mapped[int]
    due_date: Mapped[date]
    material: Mapped[str] = mapped_column(default="")
    rank: Mapped[int]  # priority: 0 runs first; the planner sets it by dragging the list
    closed: Mapped[bool] = mapped_column(default=False)  # shipped or cancelled
    sample: Mapped[bool] = mapped_column(default=False)  # made up by app.seed
    operations: Mapped[list["Operation"]] = relationship(
        order_by="Operation.seq", cascade="all, delete-orphan"
    )


class Operation(Base):
    """One step of a job on one machine, e.g. OP10 turning on L-2."""

    __tablename__ = "operations"
    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"))
    seq: Mapped[int]  # 0, 1, 2 ... shown as OP10, OP20, OP30
    name: Mapped[str] = mapped_column(default="")
    machine_id: Mapped[str] = mapped_column(ForeignKey("machines.id"))
    setup_min: Mapped[float]
    cycle_min: Mapped[float]  # per part
    status: Mapped[str] = mapped_column(default="waiting")  # waiting | running | done
