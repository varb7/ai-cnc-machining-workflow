import { useState, type FormEvent } from 'react'
import { send } from '../../api'
import { DAYS, type Calendar, type Day } from '../../types'
import { shiftTimes } from './data'
import { CheckSet, Field, NumberInput } from './fields'

const DAY_NAME: Record<Day, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun',
}
const DEFAULT: Calendar = {
  shifts_per_day: 2, first_shift_start: '08:00', hours_per_shift: 8, efficiency_pct: 80,
  working_days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'], machines_per_operator: 2,
}

/** "Mon–Sat" for an unbroken run, else "Mon, Wed, Fri". */
function dayList(days: Day[]) {
  const idx = DAYS.filter(d => days.includes(d)).map(d => DAYS.indexOf(d))
  const run = idx.length > 2 && idx.at(-1)! - idx[0] === idx.length - 1
  return run ? `${DAY_NAME[DAYS[idx[0]]]}–${DAY_NAME[DAYS[idx.at(-1)!]]}` : idx.map(i => DAY_NAME[DAYS[i]]).join(', ')
}

export function CalendarStrip({ calendar, onSaved }: {
  calendar: Calendar | null; onSaved: (c: Calendar) => void
}) {
  const [draft, setDraft] = useState<Calendar | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      onSaved(await send<Calendar>('/calendar', 'PUT', draft))
      setDraft(null)
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  const head = (
    <div className="sec-head">
      <h2 id="calendar-h">Shift calendar</h2>
      {!draft && (
        <button className="btn" onClick={() => setDraft(calendar ?? DEFAULT)}>
          {calendar ? 'Edit calendar' : 'Set calendar'}
        </button>
      )}
    </div>
  )

  if (draft) {
    const set = (p: Partial<Calendar>) => setDraft({ ...draft, ...p })
    return (
      <section aria-labelledby="calendar-h">
        {head}
        <form className="strip editing" onSubmit={save}>
          {error && <p className="form-error" role="alert">{error}</p>}
          <fieldset>
            <Field label="Shifts per day">
              <select value={draft.shifts_per_day} onChange={e => set({ shifts_per_day: Number(e.target.value) })}>
                {[1, 2, 3].map(n => <option key={n}>{n}</option>)}
              </select>
            </Field>
            <Field label="First shift starts">
              <input type="time" value={draft.first_shift_start} onChange={e => set({ first_shift_start: e.target.value })} required />
            </Field>
            <Field label="Hours per shift" unit="h"><NumberInput min={0.5} max={24} value={draft.hours_per_shift} onChange={n => set({ hours_per_shift: n })} /></Field>
            <Field label="Efficiency" unit="%"><NumberInput step="1" min={1} max={100} value={draft.efficiency_pct} onChange={n => set({ efficiency_pct: n })} /></Field>
            <Field label="Machines per operator"><NumberInput step="1" min={1} value={draft.machines_per_operator} onChange={n => set({ machines_per_operator: n })} /></Field>
          </fieldset>
          <fieldset>
            <legend className="label">Working days</legend>
            <CheckSet options={DAYS} labels={DAY_NAME} value={draft.working_days} onChange={working_days => set({ working_days })} />
          </fieldset>
          <div className="actions">
            <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save calendar'}</button>
            <button className="btn" type="button" onClick={() => { setDraft(null); setError('') }} disabled={busy}>Cancel</button>
          </div>
        </form>
      </section>
    )
  }

  if (!calendar) {
    return (
      <section aria-labelledby="calendar-h">
        {head}
        <div className="strip"><div><span className="label">Status</span><p>Not set yet. Every plan needs the shop's shifts and working days.</p></div></div>
      </section>
    )
  }

  const c = calendar
  const weekly = c.shifts_per_day * c.hours_per_shift * c.working_days.length * (c.efficiency_pct / 100)
  const shifts = Array.from({ length: c.shifts_per_day }, (_, i) => i + 1)
  return (
    <section aria-labelledby="calendar-h">
      {head}
      <dl className="strip">
        <div><dt className="label">Shifts</dt>{shifts.map(n => <dd key={n}>Shift {n}: {shiftTimes(c, n)}</dd>)}</div>
        <div><dt className="label">Working days</dt><dd>{dayList(c.working_days)}</dd></div>
        <div><dt className="label">Efficiency</dt><dd>{c.efficiency_pct}%</dd></div>
        <div><dt className="label">Machines per operator</dt><dd>{c.machines_per_operator}</dd></div>
        <div><dt className="label">Plannable hours per machine</dt><dd><strong>{+weekly.toFixed(1)} h</strong> a week</dd></div>
      </dl>
    </section>
  )
}
