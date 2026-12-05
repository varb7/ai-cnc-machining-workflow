type Problem = { loc?: (string | number)[]; msg: string }

// field paths as the backend names them -> the labels on screen
const FIELD: Record<string, string> = {
  id: 'Code', name: 'Name', type: 'Type', 'controller.make': 'Make', 'controller.model': 'Model',
  'controller.dialect': 'Program format', 'spindle.max_rpm': 'Max speed', 'spindle.power_kw': 'Power',
  'tooling.stations': 'Tool stations', shift: 'Shift', setup_types: 'Can set up',
  shifts_per_day: 'Shifts per day', first_shift_start: 'First shift starts',
  hours_per_shift: 'Hours per shift', efficiency_pct: 'Efficiency', working_days: 'Working days',
  machines_per_operator: 'Machines per operator',
}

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
]

/** An error the backend reported; the field property names the first rejected field, e.g. 'spindle.max_rpm'. */
export class ApiError extends Error {
  field?: string
}

// FastAPI sends either a sentence or a list of field problems; make both readable
function readable(detail: unknown): ApiError {
  if (typeof detail === 'string') return new ApiError(detail)
  if (Array.isArray(detail)) {
    const paths = (detail as Problem[]).map(p => (p.loc ?? []).filter(x => x !== 'body' && typeof x === 'string').join('.'))
    const err = new ApiError((detail as Problem[])
      .map(p => {
        const path = (p.loc ?? []).filter(x => x !== 'body' && typeof x === 'string').join('.')
        const msg = WORDING.reduce((m, [re, to]) => m.replace(re, to), p.msg)
        const field = FIELD[path] ?? path.replaceAll('_', ' ').replaceAll('.', ' ')
        return field ? `${field} ${msg}` : msg[0].toUpperCase() + msg.slice(1)
      })
      .join('. '))
    err.field = paths.find(Boolean)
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
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    // the Vite proxy answers 5xx with no JSON when the backend is down
    throw body ? readable(body.detail) : new ApiError(`Cannot reach the backend (${res.status})`)
  }
  return body as T
}

export const send = <T>(path: string, method: 'POST' | 'PUT' | 'DELETE', data?: unknown) =>
  api<T>(path, { method, body: data === undefined ? undefined : JSON.stringify(data) })
