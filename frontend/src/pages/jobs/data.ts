import type { Job, Operation, OpStatus } from '../../types'

/** An operation in the form; tmp keys a new, unsaved one so React keeps its inputs when it moves. */
export type Op = Operation & { tmp?: number; why?: string } // why: the machine a template picked, and why

let nextTmp = 1
export const newOp = (): Op => ({ tmp: nextTmp++, name: '', machine_id: '', setup_min: NaN, cycle_min: NaN, status: 'waiting' })

export const NEW_JOB = (): Job => ({
  id: 0, job_no: '', customer: '', part: '', revision: '', quantity: NaN, due_date: '', material: '',
  dia_mm: null, length_mm: null, template: null, rank: 0, closed: false, sample: false, operations: [newOp()],
})

/** A new job started elsewhere (Parts: "New job from this"), handed to the Jobs tab's form once. */
let draft: { job: Job; note: string } | null = null
export const offerDraft = (job: Job, note: string) => { draft = { job, note } }
export const takeDraft = () => { const d = draft; draft = null; return d }

export const OP_STATUS: Record<OpStatus, string> = { waiting: 'Waiting', running: 'Running', done: 'Done' }

/** OP10, OP20 ... from the position in the route. */
export const opNo = (i: number) => `OP${(i + 1) * 10}`

/** Machine hours an operation books: one setup plus every part's cycle. */
export const hours = (o: Operation, quantity: number) => (o.setup_min + quantity * o.cycle_min) / 60

export const jobHours = (j: Job) => j.operations.reduce((s, o) => s + hours(o, j.quantity), 0)

/** Hours to one decimal, without the unit; a dash while a number is still missing. */
export const fmtHours = (h: number) => (Number.isFinite(h) ? h.toLocaleString('en', { maximumFractionDigits: 1 }) : '—')

/** Today as YYYY-MM-DD in the shop's own time zone, comparable with due_date as text. */
export const today = () => new Date().toLocaleDateString('en-CA')

export const isLate = (j: Job) => !j.closed && j.due_date < today()

/** Whole days between two YYYY-MM-DD dates. */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

/** "Thu 3 Dec"; another year's date carries the year, "Mon 4 Jan 2027". */
export const fmtDate = (d: string) => new Date(`${d}T00:00`).toLocaleDateString('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric',
})

/** Moves one open job to a new position and renumbers the open jobs' ranks; closed jobs stay after them. */
export function moveJob(jobs: Job[], id: number, to: number): Job[] {
  const open = jobs.filter(j => !j.closed)
  const from = open.findIndex(j => j.id === id)
  if (from < 0 || to < 0 || to >= open.length || from === to) return jobs
  const [job] = open.splice(from, 1)
  open.splice(to, 0, job)
  return [...open.map((j, rank) => ({ ...j, rank })), ...jobs.filter(j => j.closed)]
}
