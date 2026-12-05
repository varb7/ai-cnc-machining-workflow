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
  rank: number // 0 runs first
  closed: boolean
  sample: boolean
  operations: Operation[]
}

export const DAYS: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const TYPE_NAME: Record<MachineType, string> = { lathe: 'Lathe', vmc: 'VMC', hmc: 'HMC' }
