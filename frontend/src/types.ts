// Mirrors backend/app/schemas.py
export type MachineType = 'lathe' | 'vmc' | 'hmc'
export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export type Machine = {
  id: string
  name: string
  type: MachineType
  // calculator_input: "X50" is 50 mm (Fanuc parameter 3401#0 on); off, 0.050 mm
  controller: { make: string; model: string; dialect: string; calculator_input: boolean }
  envelope: Record<string, number>
  spindle: { max_rpm: number; power_kw: number }
  tooling: { stations: number; live_tools: boolean }
  options: string[]
  motion: { rapid_mm_min: number; tool_change_s: number } // what the backplot times moves with
  active: boolean
}

export type Operator = {
  id: number
  name: string
  shift: number
  setup_types: MachineType[]
  active: boolean
}

export type ToolKind = 'turning' | 'boring' | 'grooving' | 'threading' | 'parting' | 'drill' | 'reamer' | 'tap' | 'end_mill' | 'face_mill' | 'other'

/** A cutting tool in stock. */
export type Tool = {
  id: string
  description: string
  kind: ToolKind
  used_on: MachineType[]
  insert: string // insert code; empty for a solid tool
  size_mm: number | null // diameter, groove or part-off width, or pitch, by kind
  quantity: number
  location: string
  active: boolean
}

export type Calendar = {
  shifts_per_day: number
  first_shift_start: string
  hours_per_shift: number
  efficiency_pct: number
  working_days: Day[]
  machines_per_operator: number
}

export type OpStatus = 'waiting' | 'running' | 'done'

export type Operation = {
  id?: number // absent until saved
  name: string
  machine_id: string
  setup_min: number
  cycle_min: number // per part
  status: OpStatus
  transfer_qty?: number | null // starts after this many parts of the operation before; none: its whole batch
  program_file_id?: number | null // the G-code it runs: a program file of the part
}

export type Job = {
  id: number
  job_no: string
  customer: string
  part: string
  revision: string
  quantity: number
  due_date: string // YYYY-MM-DD
  material: string
  dia_mm: number | null // rough size: largest diameter (or width of a milled part)
  length_mm: number | null
  template?: JobTemplate | null // the template it was made from, with the rules' own times
  rank: number // 0 runs first
  closed: boolean
  sample: boolean
  operations: Operation[]
}

/** GET /api/jobs/{id}/actuals: what the floor log says an operation really took. */
export type OpActual = { operation_id: number; good: number; scrap: number; setup_min: number | null; cycle_min: number | null }

export const DAYS: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const TYPE_NAME: Record<MachineType, string> = { lathe: 'Lathe', vmc: 'VMC', hmc: 'HMC' }

// GET /api/schedule; times are the shop's local time, "YYYY-MM-DDTHH:MM:SS"
export type JobStatus = 'on_time' | 'at_risk' | 'late' | 'blocked' | 'finished'
export type PlannedOp = {
  job_id: number; job_no: string; operation_id: number | null; seq: number; name: string
  machine_id: string; status: OpStatus; start: string; end: string
}
export type PlannedJob = {
  job_id: number; job_no: string; due_date: string; finish: string | null; status: JobStatus; problem: string
}
export type Schedule = {
  computed_at: string; operations: PlannedOp[]; jobs: PlannedJob[]
  days: { start: string; end: string }[] // working windows, one chart column each
  weeks: { start: string; hours: number }[] // Mondays, with the working hours from now on
  load: { machine_id: string; free_from: string | null; hours: number; weeks: number[] }[] // hours planned in each week
}

// ---- floor log ----
export type LogKind = 'setup' | 'run'

/** A setup or run on a machine; no end while it is still going. */
export type TimeLog = {
  id: number
  operation_id: number
  machine_id: string
  job_id: number
  job_no: string
  seq: number
  op_name: string
  operator_id: number
  operator: string
  kind: LogKind
  start: string
  end: string | null
  good: number
  scrap: number
  note: string
}

/** An open operation for a machine, with what the floor log says has really been made. */
export type FloorOp = {
  operation_id: number
  job_id: number
  job_no: string
  part: string
  seq: number
  name: string
  status: OpStatus
  quantity: number
  good: number
  scrap: number
  left: number
  setup_min: number
  cycle_min: number
  actual_setup_min: number | null
  actual_cycle_min: number | null
  planned_start: string | null
  planned_end: string | null
}

export type FloorMachine = {
  id: string
  name: string
  type: MachineType
  operator_id: number | null
  current: TimeLog | null
  since: string | null // when it began: counting parts splits a run into several entries
  ops: FloorOp[] // planned order: the first is what should run next
}

export type Floor = { now: string; machines: FloorMachine[] }

// ---- part history ----
export type PartOp = {
  seq: number; name: string; machine_id: string
  setup_min: number; cycle_min: number // the estimate it was planned with
  transfer_qty: number | null
  program_file_id: number | null
  actual_setup_min: number | null; actual_cycle_min: number | null
}

export type PartJob = {
  job_id: number; job_no: string; customer: string; revision: string; material: string
  quantity: number; due_date: string; closed: boolean; sample: boolean
  good: number; scrap: number; last_logged: string | null
  operations: PartOp[]
}

// files of a part and revision: GET/POST /api/files, GET /api/files/{id}/content
export type FileKind = 'step' | 'iges' | 'pdf' | 'program' | 'other'
export type PartFile = { id: number; part: string; revision: string; name: string; kind: FileKind; size: number; uploaded_at: string }

export type Part = { part: string; dia_mm: number | null; length_mm: number | null; jobs: PartJob[]; files: PartFile[] }

// part templates: GET /api/templates, POST /api/templates/{kind}/estimate
export type TemplateKind = 'shaft' | 'bush' | 'spacer' | 'flange' | 'pin'
export type JobTemplate = { kind: TemplateKind; dims: Record<string, number>; rule: { setup_min: number; cycle_min: number }[] }
export type TemplateOp = { name: string; machine_type: MachineType; setup_min: number; turn_pct: number; drill_pct: number }
export type Template = {
  kind: TemplateKind; name: string; dims: { key: string; label: string; required: boolean }[]
  route: TemplateOp[]; changed: boolean // the shop's own route, not the built-in one
}
export type EstimateOp = {
  name: string; machine_type: MachineType; machine_id: string; machine_note: string
  setup_min: number; cycle_min: number; rule_setup_min: number; rule_cycle_min: number
}
export type Estimate = {
  kind: TemplateKind; material_class: string; material_label: string
  dia_mm: number; length_mm: number; stock_dia_mm: number; stock_length_mm: number; removed_cm3: number
  segments: [number, number, number, number][]; holes: [number, number, number] | null
  operations: EstimateOp[]
  tuning: { scope: 'template' | 'shop' | 'none'; jobs: number; setup_factor: number; cycle_factor: number }
  note: string
}

// ---- backplot ----
export type BackplotMove = {
  kind: 'rapid' | 'cut' | 'thread'; line: number; tool: number; seconds: number
  pts: [x: number, z: number][] // X as a diameter, as the program writes it
  pitch?: number | null // threads only: the lead, mm
}
export type BackplotProblem = { line: number; level: 'error' | 'warning' | 'note'; text: string } // line 0: the whole program
export type BackplotResult = {
  machine_id: string
  complete: boolean // false when a line could not be run: the time is then at least this
  total_s: number; cut_s: number; rapid_s: number; other_s: number
  tools: { tool: number; cut_s: number; rapid_s: number }[]
  lines: number
  problems: BackplotProblem[]
  moves: BackplotMove[]
}
