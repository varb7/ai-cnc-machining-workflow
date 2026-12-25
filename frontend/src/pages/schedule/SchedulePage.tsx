import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { Plate } from '../../components/Plate'
import { Seal } from '../../components/Seal'
import type { Calendar, Job, Machine, PlannedJob, Schedule } from '../../types'
import { useFresh } from '../../useFresh'
import { OP_STATUS, fmtDate, opNo } from '../jobs/data'
import { Load } from './Load'
import { Chart } from './Chart'
import { STATUS, fmtTime, fmtWhen, margin } from './time'

const REFRESH_MS = 5 * 60_000 // the plan moves with the clock and the floor log

const StatusWord = ({ s }: { s: PlannedJob['status'] }) => (
  <span className={`label st-${s}`}>{STATUS[s]}</span>
)

export function SchedulePage() {
  const [plan, setPlan] = useState<Schedule | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [machines, setMachines] = useState<Machine[]>([])
  const [calendar, setCalendar] = useState<Calendar | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'nocal' | string>('loading')
  const [selected, setSelected] = useState<number | null>(null)
  const [stale, setStale] = useState('') // why the last recalculation failed, while the plan before it stays up
  const [busy, setBusy] = useState(false)
  const panel = useRef<HTMLElement>(null)

  const load = useCallback(() => {
    return Promise.all([
      api<Schedule>('/schedule'), api<Job[]>('/jobs'), api<Machine[]>('/machines'), api<Calendar>('/calendar'),
    ]).then(([p, j, m, c]) => {
      setPlan(p); setJobs(j); setMachines(m); setCalendar(c); setState('ready'); setStale('')
    }, (e: Error) => {
      setStale(e.message)
      setState(s => (s === 'ready' ? s : /calendar/i.test(e.message) ? 'nocal' : e.message))
    })
  }, [])
  useEffect(() => { load() }, [load])
  useFresh(load, REFRESH_MS)
  const recalculate = () => { setBusy(true); load().finally(() => setBusy(false)) }

  // Escape lets go of the selected job
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (selected !== null) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  // no seal while loading: the seal states the plan's condition, and there is none to state yet
  if (state === 'loading') return <Plate><p className="notice">Calculating the plan…</p></Plate>
  if (state === 'nocal') {
    return (
      <Plate>
        <div className="notice">
          <p><span className="label">No calendar</span> The plan needs the shop's working hours.</p>
          <p>Set shifts, hours and working days under <a href="#shop">Shop</a>, then come back here.</p>
        </div>
        <Seal />
      </Plate>
    )
  }
  if (state !== 'ready' || !plan || !calendar) {
    return (
      <Plate>
        <div className="notice">
          <p><span className="label late">Not loaded</span> {state}</p>
          <p>Start it from the <code>backend</code> folder with <code>uv run uvicorn app.main:app --reload --port 8000</code>, then reload this page.</p>
        </div>
      </Plate>
    )
  }

  const byId = new Map(plan.jobs.map(j => [j.job_id, j]))
  const rank = new Map(jobs.map(j => [j.id, j]))
  const lanes = machines.filter(m => m.active)
  const count = (s: PlannedJob['status']) => plan.jobs.filter(j => j.status === s).length
  const sample = jobs.some(j => j.sample && !j.closed)
  const toggle = (id: number) => setSelected(s => (s === id ? null : id))
  const sel = selected === null ? undefined : byId.get(selected)
  const job = selected === null ? undefined : rank.get(selected)

  const summary = [
    `${plan.jobs.length} open ${plan.jobs.length === 1 ? 'job' : 'jobs'}`,
    count('late') && `${count('late')} late`, count('at_risk') && `${count('at_risk')} at risk`,
    count('blocked') && `${count('blocked')} blocked`,
  ].filter(Boolean).join(' · ')

  return (
    <div className="stack schedule-page">
      <section aria-labelledby="plan-h">
        <div className="sec-head">
          <h2 id="plan-h">Machines</h2>
          <span className="label">{summary}{sample && ' · made-up sample jobs'}</span>
          <p className="key" aria-hidden="true">
            <span className="bar-key" /> planned <span className="bar-key running" /> running <span className="dots-key" /> idle
          </p>
          <button className="btn" type="button" onClick={recalculate} disabled={busy}>Recalculate</button>
        </div>
        {stale && (
          <p className="form-error stale" role="alert">Not recalculated: {stale.replace(/([^.?!])$/, '$1.')} This is the plan of {fmtWhen(plan.computed_at)}.</p>
        )}
        <Plate className={`chart-plate${sel ? ' split' : ''}`}>
          <div className="chart-col">
            <div className="chart-wrap">
              {plan.jobs.length === 0 && (
                <p className="notice chart-note">No open jobs to plan. Add orders under <a href="#jobs">Jobs</a> and they appear here.</p>
              )}
              <Chart plan={plan} machines={lanes} shifts={calendar.shifts_per_day} jobs={byId} selected={selected} onSelect={toggle} />
            </div>
            {/* the plate's foot says what the axis is; the seal stamps across its corner */}
            <p className="chart-foot">
              Working time only: each column is one working day, {plan.days[0] && <>{fmtTime(plan.days[0].start)}–{fmtTime(plan.days[0].end)}</>},{' '}
              {calendar.shifts_per_day} {calendar.shifts_per_day === 1 ? 'shift' : 'shifts'} at {calendar.efficiency_pct}% efficiency.
              Nights and closed days are left out.
            </p>
          </div>
          {sel && job && (
            <aside ref={panel} className="panel" aria-label={`Job ${sel.job_no}`}>
              <div className="panel-head">
                <h3>{sel.job_no}</h3>
                <span className="label">{job.customer}</span>
                <button className="btn quiet close" type="button" onClick={() => setSelected(null)}>Close</button>
              </div>
              <p className="verdict">
                <StatusWord s={sel.status} />{' '}
                {sel.finish
                  ? <>Planned to finish <strong>{fmtWhen(sel.finish)}</strong>, due {fmtDate(sel.due_date)}. {margin(sel)}.</>
                  : sel.problem || 'Every operation is done.'}
              </p>
              <dl className="facts">
                <div><dt className="label">Part</dt><dd>{job.part}{job.revision && ` rev ${job.revision}`}</dd></div>
                <div><dt className="label">Quantity</dt><dd>{job.quantity.toLocaleString('en')} <small>pcs</small></dd></div>
              </dl>
              <ol className="route-list">
                {job.operations.map((o, i) => {
                  const p = plan.operations.find(x => x.job_id === job.id && x.seq === i)
                  return (
                    <li key={o.id ?? i}>
                      <span className="op-no">{opNo(i)}</span>
                      <span className={`chip ${o.status}`}>{o.machine_id}</span>
                      <span className="what">{o.name || '—'}{i > 0 && !!o.transfer_qty && <small> after {o.transfer_qty.toLocaleString('en')} of {opNo(i - 1)}</small>}</span>
                      <span className="when">
                        {p ? <>{fmtWhen(p.start)} – {fmtWhen(p.end)}</> : OP_STATUS[o.status]}
                      </span>
                    </li>
                  )
                })}
              </ol>
              <div className="actions">
                <a className="btn" href={`#jobs/${job.id}`}>Edit in Jobs</a>
              </div>
            </aside>
          )}
          <Seal at={plan.computed_at} />
        </Plate>
      </section>

      <Load plan={plan} machines={lanes} />

      <section aria-labelledby="finish-h">
        <div className="sec-head">
          <h2 id="finish-h">Finish dates</h2>
          <span className="label">{plan.jobs.length} {plan.jobs.length === 1 ? 'job' : 'jobs'} · priority order</span>
          <p className="note">The planned finish is the date to promise the customer.</p>
        </div>
        <Plate>
          <div className="records-wrap">
            {plan.jobs.length === 0 ? (
              <p className="notice">Nothing to finish: there are no open jobs.</p>
            ) : (
              <table className="records finish">
                <thead>
                  <tr>
                    <th className="num">Order</th><th>Job</th><th>Customer</th><th>Due</th>
                    <th>Planned finish</th><th>Margin</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.jobs.map((j, i) => {
                    const job = rank.get(j.job_id)
                    return (
                      <tr key={j.job_id} className={selected === j.job_id ? 'selected' : ''} onClick={() => toggle(j.job_id)}>
                        <td className="num order">{i + 1}</td>
                        <th scope="row">
                          <button type="button" className="rowkey" aria-pressed={selected === j.job_id}
                            onClick={e => { e.stopPropagation(); toggle(j.job_id) }}>{j.job_no}</button>
                        </th>
                        <td>{job?.customer}</td>
                        <td>{fmtDate(j.due_date)}</td>
                        <td>{j.finish ? fmtWhen(j.finish) : '—'}</td>
                        <td>{j.status === 'blocked' ? j.problem : margin(j)}</td>
                        <td className="st"><StatusWord s={j.status} /></td>
                        <td className="sum">
                          {j.finish ? <>Finishes {fmtWhen(j.finish)}, due {fmtDate(j.due_date)}. {margin(j)}.</> : j.problem || 'Every operation is done.'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Plate>
      </section>
    </div>
  )
}
