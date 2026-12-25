type Problem = { loc?: (string | number)[]; msg: string }

// field paths as the backend names them -> the labels on screen
const FIELD: Record<string, string> = {
  id: 'Code', name: 'Name', type: 'Type', 'controller.make': 'Make', 'controller.model': 'Model',
  'controller.dialect': 'Program format', 'spindle.max_rpm': 'Max speed', 'spindle.power_kw': 'Power',
  'motion.rapid_mm_min': 'Rapid rate', 'motion.tool_change_s': 'Tool change',
  'tooling.stations': 'Tool stations', shift: 'Shift', setup_types: 'Can set up',
  shifts_per_day: 'Shifts per day', first_shift_start: 'First shift starts',
  hours_per_shift: 'Hours per shift', efficiency_pct: 'Efficiency', working_days: 'Working days',
  machines_per_operator: 'Machines per operator',
  job_no: 'Job no.', customer: 'Customer', part: 'Part', revision: 'Revision', quantity: 'Quantity',
  due_date: 'Due date', material: 'Material', operations: 'Operations', 'operations.name': 'Operation',
  'operations.machine_id': 'Machine', 'operations.setup_min': 'Setup time', 'operations.cycle_min': 'Cycle time', 'operations.program_file_id': 'Program',
  route: 'Route', 'route.name': 'Operation', 'route.machine_type': 'Machine type', 'route.setup_min': 'Setup time',
  'route.turn_pct': 'Turning share', 'route.drill_pct': 'Drilling share',
}
// a problem inside one item of a list is named after the item, e.g. "OP20 cycle time must be ..."
const ITEM: Record<string, (i: number) => string> = { operations: i => `OP${(i + 1) * 10}`, route: i => `OP${(i + 1) * 10}` }

// the validation library's wording -> the shop's
const WORDING: [RegExp, string][] = [
  [/^Value error, /, ''],
  [/^Field required$/, 'is required'],
  [/^String should have at least 1 character$/, 'is required'],
  [/^Input should be greater than or equal to (.+)$/, 'must be at least $1'],
  [/^Input should be greater than (.+)$/, 'must be more than $1'],
  [/^Input should be less than or equal to (.+)$/, 'must be at most $1'],
  [/^Input should be a valid integer.*$/, 'must be a whole number'],
  [/^Input should be a valid number.*$/, 'must be a number'],
  [/^String should match pattern.*$/, 'is not in the right format'],
  [/^List should have at least 1 item.*$/, 'needs at least one entry'],
  [/^Input should be a valid date.*$/, 'must be a date'],
]

/** An error the backend reported; the field property names the first rejected field, e.g. 'spindle.max_rpm'. */
export class ApiError extends Error {
  field?: string
}

// FastAPI sends either a sentence or a list of field problems; make both readable
function readable(detail: unknown): ApiError {
  if (typeof detail === 'string') return new ApiError(detail)
  if (Array.isArray(detail)) {
    const locs = (detail as Problem[]).map(p => (p.loc ?? []).filter(x => x !== 'body'))
    const err = new ApiError((detail as Problem[])
      .map((p, n) => {
        const loc = locs[n]
        const path = loc.filter(x => typeof x === 'string').join('.')
        const msg = WORDING.reduce((m, [re, to]) => m.replace(re, to), p.msg)
        // a template size's message already names the size
        let field = path.startsWith('dims.') ? '' : FIELD[path] ?? path.replaceAll('_', ' ').replaceAll('.', ' ')
        const i = loc.findIndex(x => typeof x === 'number')
        const item = i > 0 && i < loc.length - 1 && ITEM[loc[i - 1]]
        if (item) field = `${item(loc[i] as number)} ${field.toLowerCase()}`
        return field ? `${field} ${msg}` : msg[0].toUpperCase() + msg.slice(1)
      })
      .join('. '))
    err.field = locs.map(l => l.join('.')).find(Boolean) // e.g. 'operations.1.machine_id', an input's name
    return err
  }
  return new ApiError('Unexpected reply from the backend')
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch {
    throw new Error('Cannot reach the backend. Is it running?')
  }
  if (res.status === 204) return undefined as T
  const text = await res.text().catch(() => '')
  let body
  try { body = JSON.parse(text) } catch { body = null }
  if (!res.ok) {
    if (body) throw readable(body.detail)
    // the Vite proxy answers 5xx with nothing when the backend is down; a fault inside the backend says something
    throw new ApiError(text.trim()
      ? `The backend hit a fault (${res.status}). Its terminal window says what went wrong`
      : `Cannot reach the backend (${res.status})`)
  }
  return body as T
}

export const send = <T>(path: string, method: 'POST' | 'PUT' | 'DELETE', data?: unknown) =>
  api<T>(path, { method, body: data === undefined ? undefined : JSON.stringify(data) })
