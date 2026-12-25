from datetime import date, datetime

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
    # rapid rate and tool-change time, for the backplot's cycle times; {} until set (defaults apply)
    motion: Mapped[dict] = mapped_column(JSON, default=dict, server_default="{}")
    active: Mapped[bool] = mapped_column(default=True)


class Operator(Base):
    __tablename__ = "operators"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    shift: Mapped[int]
    setup_types: Mapped[list] = mapped_column(JSON)  # machine types they can set up
    active: Mapped[bool] = mapped_column(default=True)


class Tool(Base):
    """A cutting tool in the shop's stock, under the shop's own code."""

    __tablename__ = "tools"
    id: Mapped[str] = mapped_column(String(20), primary_key=True)  # e.g. "T-01"
    description: Mapped[str]
    kind: Mapped[str] = mapped_column(String(20))  # what it does: schemas.ToolKind
    used_on: Mapped[list] = mapped_column(JSON)  # machine types it fits
    insert: Mapped[str] = mapped_column(default="")  # insert code; "" for a solid tool
    size_mm: Mapped[float | None]  # what sets its cut: diameter, groove or part-off width, pitch
    quantity: Mapped[int]
    location: Mapped[str] = mapped_column(default="")
    active: Mapped[bool] = mapped_column(default=True)


class AppFlag(Base):
    """Small key/value markers, e.g. 'sample_shop' while the made-up sample data is loaded."""

    __tablename__ = "app_flags"
    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str]


class PartTemplate(Base):
    """The shop's own route for a simple-part template; a kind with no row uses the built-in route."""

    __tablename__ = "part_templates"
    kind: Mapped[str] = mapped_column(String(20), primary_key=True)  # shaft | bush | ...
    route: Mapped[list] = mapped_column(JSON)


class PartFile(Base):
    """A drawing, STEP or other file of a part and revision (app/files.py)."""

    __tablename__ = "part_files"
    id: Mapped[int] = mapped_column(primary_key=True)
    part_key: Mapped[str] = mapped_column(String(200), index=True)  # files.part_key()
    rev_key: Mapped[str] = mapped_column(String(40))  # files.rev_key(); "" for no revision
    part: Mapped[str]  # as typed on the upload, for showing
    revision: Mapped[str]
    name: Mapped[str]  # the upload's own file name
    kind: Mapped[str] = mapped_column(String(10))  # step | iges | pdf | other
    size: Mapped[int]
    path: Mapped[str]  # relative to the file store
    uploaded_at: Mapped[datetime]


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
    # rough size for finding similar parts: largest diameter (lathe) or width (mill), and length
    dia_mm: Mapped[float | None]
    length_mm: Mapped[float | None]
    rank: Mapped[int]  # priority: 0 runs first; the planner sets it by dragging the list
    # made from a part template: {kind, dims, rule: [{setup_min, cycle_min}] per operation}, so the
    # rules can be tuned against what the job really took
    template: Mapped[dict | None] = mapped_column(JSON)
    closed: Mapped[bool] = mapped_column(default=False)  # shipped or cancelled
    sample: Mapped[bool] = mapped_column(default=False)  # made up by app.seed
    operations: Mapped[list["Operation"]] = relationship(
        order_by="Operation.seq", cascade="all, delete-orphan", back_populates="job"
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
    # overlap: it may start once the operation before has made this many parts, which then move on
    # that many at a time; none waits for the whole batch
    transfer_qty: Mapped[int | None]
    # the program it runs, a file of the part; cleared if the file is deleted
    program_file_id: Mapped[int | None] = mapped_column(ForeignKey("part_files.id"), default=None)
    job: Mapped[Job] = relationship(back_populates="operations")
    logs: Mapped[list["TimeLog"]] = relationship(
        order_by="TimeLog.start", cascade="all, delete-orphan", back_populates="operation"
    )


class TimeLog(Base):
    """What really happened on a machine: a setup or a run, from start to end, with the parts made.

    An entry with no end is in progress; a machine has at most one at a time.
    """

    __tablename__ = "time_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    operation_id: Mapped[int] = mapped_column(ForeignKey("operations.id"))
    # copied from the operation when logged, so the record stays true if the job is re-routed later
    machine_id: Mapped[str] = mapped_column(ForeignKey("machines.id"))
    operator_id: Mapped[int] = mapped_column(ForeignKey("operators.id"))
    kind: Mapped[str]  # setup | run
    start: Mapped[datetime]
    end: Mapped[datetime | None]
    good: Mapped[int] = mapped_column(default=0)
    scrap: Mapped[int] = mapped_column(default=0)
    note: Mapped[str] = mapped_column(default="")
    operation: Mapped[Operation] = relationship(back_populates="logs")
    operator: Mapped[Operator] = relationship()
