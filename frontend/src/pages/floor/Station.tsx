import { useState, type FormEvent } from 'react'
import { send } from '../../api'
import type { FloorMachine, FloorOp, LogKind, Operator } from '../../types'
import { opNo, today } from '../jobs/data'
import { dateOf, fmtTime, fmtWhen, ms } from '../schedule/time'
import { NumberInput } from '../shop/fields'

/** "1 h 12 min", units in mono beside the figures (the Unit Rule). */
export function Dur({ min }: { min: number }) {
  const m = Math.max(0, Math.round(min))
  const h = Math.floor(m / 60)
  return <span className="nw">{h > 0 && <>{h} <small>h</small> </>}{m % 60} <small>min</small></span>
}

// on a phone the name takes its own line, without the separator
const OpName = ({ name }: { name: string }) => <span className="opname"><span className="sep">· </span>{name}</span>

const fmtMin = (n: number) => n.toLocaleString('en', { maximumFractionDigits: 2 })

/** Worded, so being over never rests on colour alone; small slips are not news. */
export function Over({ actual, est }: { actual: number; est: number }) {
  if (est <= 0 || actual <= est * 1.05) return null
  return <span className="over"> · {Math.round((actual / est - 1) * 100)}% over</span>
}
const n = (x: number) => x.toLocaleString('en')

/** Parts made against the order, and the real times against the estimates. */
function Counts({ o }: { o: FloorOp }) {
  return (
    <p className="st-meta">
      <strong>{n(o.good)}</strong> of {n(o.quantity)} good{o.scrap > 0 && <>, {n(o.scrap)} scrap</>} · {n(o.left)} left
      {o.actual_setup_min !== null && <><br />Setup took <Dur min={o.actual_setup_min} />, estimate <Dur min={o.setup_min} /><Over actual={o.actual_setup_min} est={o.setup_min} /></>}
      {o.actual_cycle_min !== null && (
        <><br />{fmtMin(o.actual_cycle_min)} <small>min</small> a part, estimate {fmtMin(o.cycle_min)} <small>min</small><Over actual={o.actual_cycle_min} est={o.cycle_min} /></>
      )}
    </p>
  )
}

type Props = { m: FloorMachine; operators: Operator[]; clock: () => number; onChanged: () => void }

/** One machine on the floor board: what it is doing, and the keys to start and stop. */
export function Station({ m, operators, clock, onChanged }: Props) {
  const [opId, setOpId] = useState<number | null>(null)
  const [who, setWho] = useState<number | ''>(m.operator_id ?? '')
  const [asking, setAsking] = useState<'stop' | 'count' | null>(null) // the form that is open
  const [good, setGood] = useState(NaN)
  const [scrap, setScrap] = useState(0)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const cur = m.current
  const op = m.ops.find(o => o.operation_id === opId) ?? m.ops[0]
  const curOp = cur && m.ops.find(o => o.operation_id === cur.operation_id)
  const allMade = !cur && op && op.status === 'running' && op.left === 0
  // set up already (or nothing to set up): running is the likely next key
  const runNext = op && (op.actual_setup_min !== null || op.good > 0 || op.setup_min === 0)
  const id = `st-${m.id}`
  const at = (t: string) => (dateOf(t) === today() ? fmtTime(t) : fmtWhen(t))
  const since = m.since ?? cur?.start ?? ''
  const counted = cur !== null && since !== cur.start // parts were counted on the way

  const act = (p: Promise<unknown>) => {
    setBusy(true)
    setError('')
    p.then(() => { setAsking(null); onChanged() }, (e: Error) => setError(e.message)).finally(() => setBusy(false))
  }
  const start = (kind: LogKind) => {
    if (who === '') return setError('Choose who is working first.')
    act(send('/timelogs', 'POST', { operation_id: op.operation_id, operator_id: who, kind }))
  }
  const ask = (what: 'stop' | 'count') => { setGood(NaN); setScrap(0); setNote(''); setError(''); setAsking(what) }
  const report = (e: FormEvent) => {
    e.preventDefault()
    if (asking === 'count' && !(good + scrap > 0)) return setError('Enter the parts made since the last count.')
    act(send(`/timelogs/${cur!.id}/${asking}`, 'POST', { good: Number.isNaN(good) ? 0 : good, scrap, note }))
  }

  return (
    <li className={`station ${cur ? `on ${cur.kind}` : 'idle'}`} aria-labelledby={id}>
      <div className="st-name">
        <span className="code" id={id}>{m.id}</span>
        <span className="mname">{m.name}</span>
      </div>

      <div className="st-state">
        {cur ? (
          <>
            <p className="st-line">
              <span className="tag">{cur.kind === 'setup' ? 'Setting up' : 'Running'}</span>
              <strong>{cur.job_no} {opNo(cur.seq)}</strong>{cur.op_name && <OpName name={cur.op_name} />}
            </p>
            <p className="st-meta">
              Since {at(since)} · <Dur min={(clock() - ms(since)) / 60_000} /> · {cur.operator}{counted && <> · counted {at(cur.start)}</>}
            </p>
            {curOp && <Counts o={curOp} />}
          </>
        ) : op ? (
          <>
            <p className="st-line">
              <span className="tag">Idle</span>
              {allMade
                ? <>All {n(op.quantity)} of <strong>{op.job_no} {opNo(op.seq)}</strong> made</>
                : <>Next <strong>{op.job_no} {opNo(op.seq)}</strong>{op.name && <OpName name={op.name} />}</>}
            </p>
            <Counts o={op} />
          </>
        ) : (
          <p className="st-line"><span className="tag">Idle</span> Nothing planned on this machine</p>
        )}
      </div>

      <div className="st-act">
        {cur ? (
          !asking && (
            <>
              {cur.kind === 'run' && <button className="btn big" type="button" onClick={() => ask('count')} disabled={busy}>Log count</button>}
              <button className="btn primary big" type="button" onClick={() => ask('stop')} disabled={busy}>
                Stop {cur.kind === 'setup' ? 'setup' : 'run'}
              </button>
            </>
          )
        ) : op && (
          <>
            {m.ops.length > 1 && (
              <label className="ctl big">
                <span className="sr">Operation on {m.id}</span>
                <select value={op.operation_id} onChange={e => setOpId(Number(e.target.value))}>
                  {m.ops.map(o => (
                    <option key={o.operation_id} value={o.operation_id}>{o.job_no} {opNo(o.seq)}{o.name && ` · ${o.name}`}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="ctl big who">
              <span className="sr">Who is working on {m.id}</span>
              <select value={who} aria-invalid={error.startsWith('Choose who') || undefined}
                onChange={e => { setWho(Number(e.target.value)); setError('') }}>
                <option value="" disabled>Who?</option>
                {operators.filter(o => o.active || o.id === who).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
            {allMade ? (
              <button className="btn primary big" type="button" disabled={busy}
                onClick={() => act(send(`/operations/${op.operation_id}/status`, 'PUT', { status: 'done' }))}>
                Mark {opNo(op.seq)} done
              </button>
            ) : (
              <>
                <button className={`btn big${runNext ? '' : ' primary'}`} type="button" onClick={() => start('setup')} disabled={busy}>
                  Start setup
                </button>
                <button className={`btn big${runNext ? ' primary' : ''}`} type="button" onClick={() => start('run')} disabled={busy}>
                  Start run
                </button>
              </>
            )}
          </>
        )}
      </div>

      {asking && cur && (
        <form className="stop" onSubmit={report} aria-label={asking === 'count' ? `Count parts on ${m.id}` : `Stop ${cur.kind} on ${m.id}`}>
          {(asking === 'count' || counted) && (
            <p className="hint count">
              Only the parts made since {at(cur.start)}{counted && ', the last count'}.{asking === 'count' && ' The run carries on.'}
            </p>
          )}
          <label className="field">
            <span className="label">Good parts</span>
            <span className="ctl big"><NumberInput value={good} onChange={setGood} min={0} step="1" required={cur.kind === 'run'} autoFocus /></span>
          </label>
          <label className="field">
            <span className="label">Scrap</span>
            <span className="ctl big"><NumberInput value={scrap} onChange={x => setScrap(Number.isNaN(x) ? 0 : x)} min={0} step="1" required={false} /></span>
          </label>
          <label className="field note">
            <span className="label">Note</span>
            <span className="ctl big"><input value={note} onChange={e => setNote(e.target.value)} placeholder="Insert changed, chips on part…" /></span>
          </label>
          {/* likely a slip of the finger, but extra parts do happen: said, not refused */}
          {curOp && good > curOp.left && (
            <p className="over-count" role="status">
              That makes {n(curOp.good + good)} of {n(curOp.quantity)}: {n(good - curOp.left)} more than the order. Check the count.
            </p>
          )}
          <span className="stop-keys">
            <button className="btn primary big" type="submit" disabled={busy}>{busy ? 'Saving…' : asking === 'count' ? 'Save count' : `Stop ${cur.kind}`}</button>
            <button className="btn big" type="button" onClick={() => { setAsking(null); setError('') }} disabled={busy}>Cancel</button>
          </span>
        </form>
      )}
      {error && <p className="form-error st-error" role="alert">{error}</p>}
    </li>
  )
}
