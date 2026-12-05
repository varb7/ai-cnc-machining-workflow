import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { api, send } from '../../api'
import { Plate } from '../../components/Plate'
import { Section } from '../../components/Section'
import type { Job, Machine } from '../../types'
import { JobForm } from './JobForm'
import { NEW_JOB, OP_STATUS, takeDraft, daysBetween, fmtDate, fmtHours, isLate, jobHours, moveJob, opNo, today } from './data'

type View = 'open' | 'late' | 'closed'
const byRank = (a: Job, b: Job) => Number(a.closed) - Number(b.closed) || a.rank - b.rank

export function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [machines, setMachines] = useState<Machine[]>([])
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')
  // "#jobs/12" (the Schedule's "Edit in Jobs") opens job 12
  const [open, setOpen] = useState<number | 'new' | null>(() => {
    // "#jobs/12" opens job 12, "#jobs/new" the new-job form
    const key = location.hash.split('/')[1]
    return key === 'new' ? 'new' : Number(key) || null
  })
  useEffect(() => { if (location.hash.includes('/')) history.replaceState(null, '', '#jobs') }, [])
  // a new job prefilled from a past one ("New job from this" on Parts)
  const [draft, setDraft] = useState(() => (open === 'new' ? takeDraft() : null))
  const [view, setView] = useState<View>('open')
  const [dragId, setDragId] = useState<number | null>(null)
  const [said, setSaid] = useState('') // read out after a move
  const [orderError, setOrderError] = useState('')
  const [asking, setAsking] = useState(false)
  const before = useRef('') // open job ids when a drag started
  const latest = useRef(jobs)
  useEffect(() => { latest.current = jobs })

  const load = () => Promise.all([api<Job[]>('/jobs'), api<Machine[]>('/machines')]).then(([j, m]) => {
    setJobs(j); setMachines(m); setState('ready')
  }, (e: Error) => setState(e.message))
  useEffect(() => { load() }, [])

  const ids = (list: Job[]) => list.filter(j => !j.closed).map(j => j.id).join()
  const saveOrder = (list: Job[]) => {
    setOrderError('')
    send('/jobs/order', 'PUT', list.filter(j => !j.closed).map(j => j.id))
      .catch((e: Error) => { setOrderError(`The new order was not saved: ${e.message}`); load() })
  }

  // dragging: the window follows the pointer (a row React moves would lose a captured pointer),
  // and the job jumps to whichever row the pointer is over
  useEffect(() => {
    if (dragId === null) return
    const move = (e: globalThis.PointerEvent) => {
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('tr[data-job]')
      const over = Number(row?.dataset.job)
      if (over && over !== dragId) setJobs(js => moveJob(js, dragId, js.filter(j => !j.closed).findIndex(j => j.id === over)))
    }
    const up = () => {
      setDragId(null)
      const list = latest.current
      if (ids(list) === before.current) return
      saveOrder(list)
      const open = list.filter(j => !j.closed)
      setSaid(`${open.find(j => j.id === dragId)?.job_no} is now number ${open.findIndex(j => j.id === dragId) + 1} of ${open.length}`)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
  }, [dragId]) // eslint-disable-line react-hooks/exhaustive-deps -- the handlers read the latest list through a ref

  if (state === 'loading') return <Plate><p className="notice">Loading jobs…</p></Plate>
  if (state !== 'ready') {
    return (
      <Plate>
        <div className="notice">
          <p><span className="label late">Not loaded</span> {state}</p>
          <p>Start it from the <code>backend</code> folder with <code>uv run uvicorn app.main:app --reload --port 8000</code>, then reload this page.</p>
        </div>
      </Plate>
    )
  }

  const openJobs = jobs.filter(j => !j.closed)
  const late = openJobs.filter(isLate)
  const closed = jobs.filter(j => j.closed)
  const shown = view === 'open' ? openJobs : view === 'late' ? late : closed
  const samples = jobs.filter(j => j.sample).length
  const job = open === 'new' ? draft?.job ?? NEW_JOB() : jobs.find(j => j.id === open)
  const customers = [...new Set(jobs.map(j => j.customer))].sort()
  const close = () => {
    if (typeof open === 'number') {
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-row="j:${open}"]`)?.focus())
    }
    setOpen(null)
  }

  const grab = (e: PointerEvent, id: number) => {
    if (e.button !== 0) return
    e.preventDefault() // no text selection while dragging
    before.current = ids(jobs)
    setDragId(id)
  }
  const nudge = (e: KeyboardEvent, id: number, at: number) => {
    const to = e.key === 'ArrowUp' ? at - 1 : e.key === 'ArrowDown' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? openJobs.length - 1 : -1
    if (to < 0 || to >= openJobs.length || to === at) return
    e.preventDefault()
    const next = moveJob(jobs, id, to)
    setJobs(next); saveOrder(next)
    setSaid(`${jobs.find(j => j.id === id)?.job_no} is now number ${to + 1} of ${openJobs.length}`)
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-grip="${id}"]`)?.focus())
  }

  const VIEWS: [View, string, number][] = [['open', 'Open', openJobs.length], ['late', 'Late', late.length], ['closed', 'Closed', closed.length]]
  const tools = (
    <div className="tools">
      <div className="seg" role="group" aria-label="Show">
        {VIEWS.map(([v, label, n]) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
            className={v === 'late' && n > 0 ? 'late' : ''}>
            {label} <span>{n}</span>
          </button>
        ))}
      </div>
      <p className="hint">
        {view === 'open' ? 'Top of the list runs first. Drag a job by its grip to change the order.'
          : view === 'late' ? 'Open jobs past their due date, numbered by priority. Reorder them under Open.'
            : 'Jobs that have shipped. Reopen one from its panel.'}
      </p>
      <p className="key" aria-hidden="true">
        <span className="chip waiting">L-1</span> waiting <span className="chip running">L-1</span> running <span className="chip done">L-1</span> done
      </p>
    </div>
  )

  return (
    <div className="stack jobs-page">
      {samples > 0 && (
        <div className="sample" role="note">
          <span className="label">Made-up sample jobs</span>
          <p>{samples} of these jobs are invented, to show how the list works. Delete them before you enter real orders; jobs you add yourself stay.</p>
          {asking ? (
            <span className="ask">
              <button className="btn primary" onClick={() => send('/jobs/sample', 'DELETE').then(() => { setAsking(false); setOpen(null); load() })}>
                Delete {samples} sample jobs
              </button>
              <button className="btn" onClick={() => setAsking(false)} autoFocus>Keep them</button>
            </span>
          ) : (
            <button className="btn" onClick={() => setAsking(true)}>Delete sample jobs</button>
          )}
        </div>
      )}

      <Section id="jobs" title="Jobs" count={<>{openJobs.length} open · {fmtHours(openJobs.reduce((s, j) => s + jobHours(j), 0))} <span className="si">h</span> of machine time</>}
        onAdd={() => { setDraft(null); setOpen('new') }} addLabel="Add job" open={open !== null} tools={tools}
        panel={job && (
          <JobForm key={open} record={job} isNew={open === 'new'} machines={machines} customers={customers} onCancel={close}
            note={open === 'new' ? draft?.note : undefined}
            onSaved={j => { setJobs([...jobs.filter(r => r.id !== j.id), j].sort(byRank)); setOpen(j.id) }}
            onDeleted={() => { setJobs(jobs.filter(r => r.id !== open)); setOpen(null) }} />
        )}>
        {orderError && <p className="form-error" role="alert">{orderError}</p>}
        <p className="sr" aria-live="polite">{said}</p>
        {shown.length === 0 ? (
          <p className="notice">
            {view === 'open' ? 'No open jobs. Add the first order with Add job.'
              : view === 'late' ? 'Nothing is late: every open job is due today or later.'
                : 'No closed jobs yet. Close a job from its panel once it has shipped.'}
          </p>
        ) : (
          <table className={`records jobs${dragId ? ' dragging' : ''}`}>
            <thead>
              <tr>
                {view !== 'closed' && <th className="num">Order</th>}<th>Job</th><th>Customer</th><th className="col-part">Part</th>
                <th className="num">Qty</th><th>Due</th><th>Route</th><th className="num col-time">Machine time</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(j => {
                const at = openJobs.indexOf(j)
                const overdue = isLate(j) ? daysBetween(j.due_date, today()) : 0
                return (
                  <tr key={j.id} data-job={j.id} onClick={() => setOpen(j.id)}
                    className={`${open === j.id ? 'selected' : ''}${dragId === j.id ? ' lifted' : ''}`}>
                    {view !== 'closed' && <td className="num order">
                      {view === 'open' ? (
                        <button type="button" className="grip" data-grip={j.id}
                          aria-label={`Order ${at + 1} of ${openJobs.length}, ${j.job_no}. Move with the up and down arrow keys.`}
                          onClick={e => e.stopPropagation()} onKeyDown={e => nudge(e, j.id, at)}
                          onPointerDown={e => grab(e, j.id)}>
                          <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true">
                            {[2, 7, 12].flatMap(y => [<circle key={`a${y}`} cx="2" cy={y} r="1.2" />, <circle key={`b${y}`} cx="6" cy={y} r="1.2" />])}
                          </svg>
                          {at + 1}
                        </button>
                      ) : at + 1}
                    </td>}
                    <th scope="row">
                      <button type="button" className="rowkey" data-row={`j:${j.id}`} aria-pressed={open === j.id}>{j.job_no}</button>
                    </th>
                    <td>{j.customer}</td>
                    <td className="col-part">{j.part}{j.revision && <small> rev {j.revision}</small>}</td>
                    <td className="num">{j.quantity.toLocaleString('en')}</td>
                    <td>
                      <span className="nw">{fmtDate(j.due_date)}</span>
                      {overdue > 0 && <> <span className="label late">{overdue === 1 ? '1 day late' : `${overdue} days late`}</span></>}
                    </td>
                    <td>
                      <span className="route">
                        {j.operations.map((o, i) => (
                          <span key={o.id ?? i} className={`chip ${o.status}`} title={`${opNo(i)} ${o.name}: ${OP_STATUS[o.status]}`}>
                            {o.machine_id}<span className="sr"> {OP_STATUS[o.status].toLowerCase()}</span>
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className="num col-time">{fmtHours(jobHours(j))} <small>h</small></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  )
}
