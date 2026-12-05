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

export const DAYS: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const TYPE_NAME: Record<MachineType, string> = { lathe: 'Lathe', vmc: 'VMC', hmc: 'HMC' }
