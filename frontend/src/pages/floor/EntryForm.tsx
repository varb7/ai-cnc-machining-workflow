import { useState, type FormEvent } from 'react'
import { send } from '../../api'
import type { FloorMachine, LogKind, Operator, TimeLog } from '../../types'
import { opNo } from '../jobs/data'
import { ConfirmDelete, Field, NumberInput } from '../shop/fields'

// the backend sends "2027-01-04T09:00:00"; the browser's date-time box wants "2027-01-04T09:00"
const toBox = (t: string | null) => (t ? t.slice(0, 16) : '')
// a time left as it was keeps its seconds: rounding both ends down can make a short entry end as it starts
const fromBox = (v: string, was: string | null = null) => (v === toBox(was) ? was : v ? `${v}:00` : null)

type Props = {
  entry: TimeLog | null // null: a new entry for something that was not logged at the time
  day: string
  machines: FloorMachine[]
  operators: Operator[]
  onDone: () => void
  onCancel: () => void
}

/** The supervisor's correction: who, what, when and how many. */
export function EntryForm({ entry, day, machines, operators, onDone, onCancel }: Props) {
  const [opId, setOpId] = useState<number | ''>(entry?.operation_id ?? '')
  const [who, setWho] = useState<number | ''>(entry?.operator_id ?? '')
  const [kind, setKind] = useState<LogKind>(entry?.kind ?? 'run')
  const [start, setStart] = useState(toBox(entry?.start ?? null) || `${day}T08:00`)
  const [end, setEnd] = useState(toBox(entry?.end ?? null))
  const [good, setGood] = useState(entry?.good ?? 0)
  const [scrap, setScrap] = useState(entry?.scrap ?? 0)
  const [note, setNote] = useState(entry?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = (p: Promise<unknown>) => {
    setBusy(true)
    setError('')
    p.then(onDone, (e: Error) => { setError(e.message); setBusy(false) })
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    const body = {
      operator_id: who, kind, start: fromBox(start, entry?.start), end: fromBox(end, entry?.end),
      good: Number.isNaN(good) ? 0 : good, scrap: Number.isNaN(scrap) ? 0 : scrap, note,
    }
    run(entry ? send(`/timelogs/${entry.id}`, 'PUT', body) : send('/timelogs', 'POST', { ...body, operation_id: opId }))
  }

  return (
    <form className="panel" onSubmit={save} aria-label={entry ? 'Correct entry' : 'Add entry'}>
      <div className="panel-head">
        <h3>{entry ? `${entry.job_no} ${opNo(entry.seq)}` : 'Add an entry'}</h3>
        <span className="label">{entry ? entry.machine_id : 'Not logged at the time'}</span>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}

      <fieldset>
        {!entry && (
          <Field label="Operation" wide>
            <select value={opId} required onChange={e => setOpId(Number(e.target.value))}>
              <option value="" disabled>Choose</option>
              {machines.filter(m => m.ops.length).map(m => (
                <optgroup key={m.id} label={`${m.id} · ${m.name}`}>
                  {m.ops.map(o => (
                    <option key={o.operation_id} value={o.operation_id}>{o.job_no} {opNo(o.seq)}{o.name && ` · ${o.name}`}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
        )}
        <Field label="Operator">
          <select value={who} required onChange={e => setWho(Number(e.target.value))}>
            <option value="" disabled>Choose</option>
            {operators.filter(o => o.active || o.id === who).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </Field>
        <div className="field">
          <span className="label" id="kind-l">Kind</span>
          <span className="seg" role="group" aria-labelledby="kind-l">
            {(['setup', 'run'] as const).map(k => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k === 'setup' ? 'Setup' : 'Run'}
              </button>
            ))}
          </span>
        </div>
        <Field label="Start" wide>
          <input type="datetime-local" value={start} required onChange={e => setStart(e.target.value)} />
        </Field>
        <Field label="End" wide>
          <input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} />
        </Field>
        <p className="hint wide">Leave the end empty while it is still going.</p>
        <Field label="Good parts">
          <NumberInput value={good} onChange={setGood} min={0} step="1" required={false} />
        </Field>
        <Field label="Scrap">
          <NumberInput value={scrap} onChange={setScrap} min={0} step="1" required={false} />
        </Field>
        <Field label="Note" wide>
          <input value={note} onChange={e => setNote(e.target.value)} />
        </Field>
      </fieldset>

      <div className="actions">
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : entry ? 'Save changes' : 'Add'}</button>
        <button className="btn" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
        {entry && (
          <ConfirmDelete what="this entry" instead="correct its times or counts" busy={busy}
            onDelete={() => run(send(`/timelogs/${entry.id}`, 'DELETE'))} />
        )}
      </div>
    </form>
  )
}
