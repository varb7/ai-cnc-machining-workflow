"""What the API accepts and returns. Validation of shop data lives here."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, NaiveDatetime, model_validator

MachineType = Literal["lathe", "vmc", "hmc"]
Day = Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


class Controller(BaseModel):
    make: str = Field(min_length=1)
    model: str = Field(min_length=1)
    dialect: str = Field(min_length=1)  # which post-processor writes its code, e.g. fanuc_t
    # Fanuc parameter 3401#0: on, "X50" means 50 mm; off (the factory setting), 0.050 mm
    calculator_input: bool = True


class Spindle(BaseModel):
    max_rpm: int = Field(gt=0)
    power_kw: float = Field(gt=0)


class Tooling(BaseModel):
    stations: int = Field(gt=0)
    live_tools: bool = False


class Motion(BaseModel):
    """What the backplot times moves with; typical values until the shop measures its own."""

    rapid_mm_min: int = Field(default=20000, gt=0)
    tool_change_s: float = Field(default=1.5, gt=0)


class MachineFields(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    name: str = Field(min_length=1)
    type: MachineType
    controller: Controller
    # lathe: max_turn_dia, max_turn_len, bar_capacity; mill: x, y, z travel (mm)
    envelope: dict[str, float]
    spindle: Spindle
    tooling: Tooling
    options: list[str] = []  # bar_feeder, 4th_axis, ...
    motion: Motion = Motion()
    active: bool = True


class Machine(MachineFields):
    id: str = Field(min_length=1, max_length=20, pattern=r"^\S+$")


class OperatorFields(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    name: str = Field(min_length=1)
    shift: int = Field(ge=1)
    setup_types: list[MachineType] = []
    active: bool = True


class Operator(OperatorFields):
    id: int


ToolKind = Literal[
    "turning",
    "boring",
    "grooving",
    "threading",
    "parting",
    "drill",
    "reamer",
    "tap",
    "end_mill",
    "face_mill",
    "other",
]


class ToolFields(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    description: str = Field(min_length=1)
    kind: ToolKind
    used_on: list[MachineType] = Field(min_length=1)
    insert: str = ""
    size_mm: float | None = Field(default=None, gt=0)
    quantity: int = Field(ge=0)
    location: str = ""
    active: bool = True


class Tool(ToolFields):
    id: str = Field(min_length=1, max_length=20, pattern=r"^\S+$")


class Calendar(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    shifts_per_day: int = Field(ge=1, le=3)
    first_shift_start: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    hours_per_shift: float = Field(gt=0)
    efficiency_pct: int = Field(ge=1, le=100)
    working_days: list[Day] = Field(min_length=1)
    machines_per_operator: int = Field(ge=1)

    @model_validator(mode="after")
    def fits_in_a_day(self):
        if self.shifts_per_day * self.hours_per_shift > 24:
            raise ValueError("shifts per day times hours per shift adds up to more than 24 hours")
        if len(set(self.working_days)) != len(self.working_days):
            raise ValueError("a working day is listed twice")
        return self


class OperationFields(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int | None = None  # absent for a new operation; kept so later time logs stay attached
    name: str = ""
    machine_id: str = Field(min_length=1)
    setup_min: float = Field(ge=0)
    cycle_min: float = Field(gt=0)
    status: Literal["waiting", "running", "done"] = "waiting"
    # starts after this many parts of the operation before; none: after its whole batch
    transfer_qty: int | None = Field(default=None, gt=0)
    program_file_id: int | None = (
        None  # the G-code it runs: a program file of the part (app/files.py)
    )


TemplateKind = Literal["shaft", "bush", "spacer", "flange", "pin"]


class RuleTimes(BaseModel):
    setup_min: float = Field(ge=0)
    cycle_min: float = Field(ge=0)


class JobTemplate(BaseModel):
    """The template a job was made from, and the times its rules gave before any tuning."""

    kind: TemplateKind
    dims: dict[str, float]
    rule: list[RuleTimes]


class JobFields(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    job_no: str = Field(min_length=1, max_length=30, pattern=r"^\S+$")
    customer: str = Field(min_length=1)
    part: str = Field(min_length=1)
    revision: str = ""
    quantity: int = Field(gt=0)
    due_date: date
    material: str = ""
    dia_mm: float | None = Field(default=None, gt=0)  # largest diameter, or width for a milled part
    length_mm: float | None = Field(default=None, gt=0)
    template: JobTemplate | None = None
    closed: bool = False
    operations: list[OperationFields] = Field(min_length=1)


class Job(JobFields):
    id: int
    rank: int
    sample: bool
    operations: list[OperationFields]


class OpActual(BaseModel):
    """What the floor log says an operation really took so far."""

    operation_id: int
    good: int
    scrap: int
    setup_min: float | None  # finished setups, added up
    cycle_min: float | None  # run time per part made (good + scrap)


class PlannedOp(BaseModel):
    job_id: int
    job_no: str
    operation_id: int | None
    seq: int
    name: str
    machine_id: str
    status: Literal["waiting", "running", "done"]
    start: datetime
    end: datetime


class PlannedJob(BaseModel):
    job_id: int
    job_no: str
    due_date: date
    finish: datetime | None
    status: Literal["on_time", "at_risk", "late", "blocked", "finished"]
    problem: str


class WorkDay(BaseModel):
    start: datetime
    end: datetime


class LoadWeek(BaseModel):
    start: date  # its Monday
    hours: float  # working hours in it, from now on


class MachineLoad(BaseModel):
    machine_id: str
    free_from: datetime | None  # none: nothing is planned on it
    hours: float  # all the work planned on it
    weeks: list[float]  # hours planned in each of Schedule.weeks


class Schedule(BaseModel):
    computed_at: datetime
    operations: list[PlannedOp]
    jobs: list[PlannedJob]
    days: list[WorkDay]  # working windows the chart draws as columns
    weeks: list[LoadWeek]
    load: list[MachineLoad]


# ---- floor log ----
LogKind = Literal["setup", "run"]


class TimeLogStop(BaseModel):
    """What the operator reports when a setup or run stops."""

    good: int = Field(default=0, ge=0)
    scrap: int = Field(default=0, ge=0)
    note: str = ""


class TimeLogCount(TimeLogStop):
    """Parts made since the last count, while the run carries on."""

    @model_validator(mode="after")
    def _some_parts(self):
        if self.good + self.scrap == 0:
            raise ValueError("Enter the parts made since the last count")
        return self


class TimeLogFields(TimeLogStop):
    """A whole entry, as the supervisor corrects or adds it afterwards."""

    operator_id: int
    kind: LogKind
    start: NaiveDatetime  # the shop's local time, with no zone
    end: NaiveDatetime | None = None  # none: still in progress

    @model_validator(mode="after")
    def _ends_after_start(self):
        if self.end is not None and self.end <= self.start:
            raise ValueError("The end must be after the start")
        return self


class TimeLogStart(BaseModel):
    """Start a setup or run now; or, with start (and end), add one that was forgotten."""

    operation_id: int
    operator_id: int
    kind: LogKind
    start: NaiveDatetime | None = None
    end: NaiveDatetime | None = None
    good: int = Field(default=0, ge=0)
    scrap: int = Field(default=0, ge=0)
    note: str = ""


class TimeLog(TimeLogFields):
    model_config = ConfigDict(from_attributes=True)
    id: int
    operation_id: int
    machine_id: str
    job_id: int
    job_no: str
    seq: int
    op_name: str
    operator: str


class OpStatus(BaseModel):
    status: Literal["waiting", "running", "done"]


class FloorOp(BaseModel):
    """An open operation waiting for or on a machine, with what has really been made so far."""

    operation_id: int
    job_id: int
    job_no: str
    part: str
    seq: int
    name: str
    status: Literal["waiting", "running", "done"]
    quantity: int
    good: int
    scrap: int
    left: int
    setup_min: float
    cycle_min: float
    actual_setup_min: float | None  # finished setups, added up
    actual_cycle_min: float | None  # run time per part made (good + scrap)
    planned_start: datetime | None
    planned_end: datetime | None


class FloorMachine(BaseModel):
    id: str
    name: str
    type: str
    operator_id: int | None  # who logged on it last, offered first next time
    current: TimeLog | None  # the setup or run in progress
    since: datetime | None  # when it began; counts on the way split a run into several entries
    ops: list[FloorOp]  # in planned order: the first is what should run next


class Floor(BaseModel):
    now: datetime
    machines: list[FloorMachine]


# ---- part history ----
class PartOp(BaseModel):
    """One operation of a past job: the estimate it was planned with and what really happened."""

    seq: int
    name: str
    machine_id: str
    setup_min: float
    cycle_min: float
    transfer_qty: int | None = None
    program_file_id: int | None = None
    actual_setup_min: float | None
    actual_cycle_min: float | None


class PartJob(BaseModel):
    job_id: int
    job_no: str
    customer: str
    revision: str
    material: str
    quantity: int
    due_date: date
    closed: bool
    sample: bool  # made up by app.seed
    good: int  # parts that passed the last operation
    scrap: int  # all operations
    last_logged: datetime | None
    operations: list[PartOp]


FileKind = Literal["step", "iges", "pdf", "program", "other"]


class PartFile(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    part: str
    revision: str
    name: str
    kind: FileKind
    size: int
    uploaded_at: datetime


class Part(BaseModel):
    """Every job of one part number, newest first."""

    part: str
    dia_mm: float | None  # from the newest job that has a size
    length_mm: float | None
    jobs: list[PartJob]
    files: list[PartFile] = []  # every revision's, newest revision first


# ---- part templates ----
class TemplateOp(BaseModel):
    name: str = Field(min_length=1)
    machine_type: MachineType
    setup_min: float = Field(ge=0)
    turn_pct: float = Field(ge=0, le=100)  # this operation's share of the part's turning time
    drill_pct: float = Field(ge=0, le=100)  # and of its bolt holes


class TemplateRoute(BaseModel):
    route: list[TemplateOp] = Field(min_length=1)

    @model_validator(mode="after")
    def _shares_add_up(self):
        turn = sum(o.turn_pct for o in self.route)
        drill = sum(o.drill_pct for o in self.route)
        if abs(turn - 100) > 0.01:
            raise ValueError(f"The turning shares add up to {turn:g}%; they must make 100%")
        if drill and abs(drill - 100) > 0.01:
            raise ValueError(f"The drilling shares add up to {drill:g}%; they must make 100% or 0%")
        return self


class TemplateDim(BaseModel):
    key: str
    label: str
    required: bool


class Template(TemplateRoute):
    kind: TemplateKind
    name: str
    dims: list[TemplateDim]
    changed: bool  # the shop's own route, not the built-in one


class EstimateIn(BaseModel):
    dims: dict[str, float | None]
    material: str = ""


class EstimateOp(BaseModel):
    name: str
    machine_type: MachineType
    machine_id: str  # "" when no active machine fits
    machine_note: str
    setup_min: float
    cycle_min: float
    rule_setup_min: float
    rule_cycle_min: float


class Tuning(BaseModel):
    scope: Literal["template", "shop", "none"]
    jobs: int
    setup_factor: float
    cycle_factor: float


class Estimate(BaseModel):
    kind: TemplateKind
    material_class: str
    material_label: str
    dia_mm: float
    length_mm: float
    stock_dia_mm: float
    stock_length_mm: float
    removed_cm3: float
    segments: list[tuple[float, float, float, float]]  # z0, z1, outer radius, bore radius
    holes: tuple[int, float, float] | None  # count, hole circle, hole diameter
    operations: list[EstimateOp]
    tuning: Tuning
    note: str


# ---- backplot ----
class BackplotRequest(BaseModel):
    """The program as text (Backplot tab), or a program file of a part (an operation's program)."""

    machine_id: str
    program: str | None = Field(default=None, max_length=2_000_000)
    file_id: int | None = None


class BackplotProblem(BaseModel):
    line: int  # 0: the whole program
    level: Literal["error", "warning", "note"]
    text: str


class BackplotMove(BaseModel):
    kind: Literal["rapid", "cut", "thread"]
    line: int
    tool: int
    seconds: float
    pts: list[tuple[float, float]]  # (X diameter, Z)
    pitch: float | None = None  # threads only: the lead, mm


class BackplotTool(BaseModel):
    tool: int
    cut_s: float
    rapid_s: float


class BackplotResult(BaseModel):
    machine_id: str
    complete: bool  # false when any line could not be run: the time is then a lower bound
    total_s: float
    cut_s: float
    rapid_s: float
    other_s: float
    tools: list[BackplotTool]
    lines: int
    problems: list[BackplotProblem]
    moves: list[BackplotMove]
