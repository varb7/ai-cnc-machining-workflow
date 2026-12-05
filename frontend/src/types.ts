// Mirrors backend/app/schemas.py
export type MachineType = 'lathe' | 'vmc' | 'hmc'
export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export type Machine = {
  id: string
  name: string
  type: MachineType
  controller: { make: string; model: string; dialect: string }
  envelope: Record<string, number>
  spindle: { max_rpm: number; power_kw: number }
  tooling: { stations: number; live_tools: boolean }
  options: string[]
  active: boolean
}

export type Operator = {
  id: number
  name: string
  shift: number
  setup_types: MachineType[]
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
  rank: number // 0 runs first
  closed: boolean
  sample: boolean
  operations: Operation[]
}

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
  ops: FloorOp[] // planned order: the first is what should run next
}

export type Floor = { now: string; machines: FloorMachine[] }

// ---- part history ----
export type PartOp = {
  seq: number; name: string; machine_id: string
  setup_min: number; cycle_min: number // the estimate it was planned with
  actual_setup_min: number | null; actual_cycle_min: number | null
}

export type PartJob = {
  job_id: number; job_no: string; customer: string; revision: string; material: string
  quantity: number; due_date: string; closed: boolean; sample: boolean
  good: number; scrap: number; last_logged: string | null
  operations: PartOp[]
}

export type Part = { part: string; dia_mm: number | null; length_mm: number | null; jobs: PartJob[] }
