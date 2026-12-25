import type { Calendar, Machine, Operator, Tool, ToolKind } from '../../types'

export const NEW_MACHINE: Machine = {
  id: '', name: '', type: 'lathe', controller: { make: 'fanuc', model: '', dialect: 'fanuc_t', calculator_input: true },
  envelope: {}, spindle: { max_rpm: NaN, power_kw: NaN }, tooling: { stations: NaN, live_tools: false },
  options: [], motion: { rapid_mm_min: 20000, tool_change_s: 1.5 }, active: true,
}

export const NEW_OPERATOR: Operator = { id: 0, name: '', shift: 1, setup_types: [], active: true }

export const NEW_TOOL: Tool = {
  id: '', description: '', kind: 'turning', used_on: ['lathe'], insert: '', size_mm: null, quantity: 1, location: '', active: true,
}

export const TOOL_KIND: Record<ToolKind, string> = {
  turning: 'Turning', boring: 'Boring', grooving: 'Grooving', threading: 'Threading', parting: 'Parting off',
  drill: 'Drill', reamer: 'Reamer', tap: 'Tap', end_mill: 'End mill', face_mill: 'Face mill', other: 'Other',
}

/** What a tool's size means depends on what it does; a turning tool has none. */
export const TOOL_SIZE: Record<ToolKind, string> = {
  turning: '', boring: 'Bar diameter', grooving: 'Width', threading: 'Pitch', parting: 'Width',
  drill: 'Diameter', reamer: 'Diameter', tap: 'Pitch', end_mill: 'Diameter', face_mill: 'Diameter', other: 'Size',
}

export const OPTION_NAME: Record<string, string> = {
  bar_feeder: 'Bar feeder', c_axis: 'C-axis', y_axis: 'Y-axis', sub_spindle: 'Sub-spindle',
  tailstock: 'Tailstock', '4th_axis': '4th axis', '5th_axis': '5th axis', probe: 'Probe',
  through_spindle_coolant: 'Through-spindle coolant',
}

const clock = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** "08:00–16:00" for shift n (1-based). */
export function shiftTimes(c: Calendar, n: number) {
  const [h, m] = c.first_shift_start.split(':').map(Number)
  const start = h * 60 + m + (n - 1) * c.hours_per_shift * 60
  return `${clock(start)}–${clock(start + c.hours_per_shift * 60)}`
}
