import { useEffect, useState } from 'react'
import { api } from '../../api'
import { Files } from '../../components/Files'
import { Plate } from '../../components/Plate'
import type { Part, PartJob, PartOp } from '../../types'
import { Dur, Over } from '../floor/Station'
import { NEW_JOB, fmtDate, newOp, offerDraft, opNo } from '../jobs/data'
import { NumberInput } from '../shop/fields'

const n = (x: number) => x.toLocaleString('en')
const fmtMin = (x: number) => x.toLocaleString('en', { maximumFractionDigits: 2 })
const hasActuals = (j: PartJob) => j.operations.some(o => o.actual_setup_min !== null || o.actual_cycle_min !== null)

/** "110 × 32 mm", or nothing when the jobs never had a size. */
function Size({ p }: { p: Part }) {
  if (p.dia_mm === null && p.length_mm === null) return null
  const parts = [p.dia_mm, p.length_mm].filter((x): x is number => x !== null).map(n)
  return <span className="psize">{parts.join(' × ')} <small>mm</small></span>
}

/** One operation: what it really took, against the estimate; each figure still an estimate says so. */
function OpTimes({ o, closed }: { o: PartOp; closed: boolean }) {
  const real = o.actual_setup_min !== null || o.actual_cycle_min !== null
  const est = real && <span className="est"> (estimate)</span>
  return (
    <li className={real ? '' : 'planned'}>
      <span className="op-key">{opNo(o.seq)} {o.machine_id}</span>
      <span>
        <span className="ph">
          setup <Dur min={o.actual_setup_min ?? o.setup_min} />
          {o.actual_setup_min !== null ? <Over actual={o.actual_setup_min} est={o.setup_min} /> : est}
        </span>
        {' · '}
        <span className="ph">
          {fmtMin(o.actual_cycle_min ?? o.cycle_min)} <small>min</small> a part
          {o.actual_cycle_min !== null ? <Over actual={o.actual_cycle_min} est={o.cycle_min} /> : est}
        </span>
        {!real && <>{' · '}<span className="est ph">{closed ? 'nothing logged' : 'planned, not run yet'}</span></>}
      </span>
    </li>
  )
}

type Key = 'actual_setup_min' | 'actual_cycle_min'

/** Start a new job with this part's details and route. Each time is the latest one really measured
 *  on that operation, from whichever job ran it; the estimate, named in the note, where none did. */
function newJobFrom(p: Part) {
  const route = p.jobs.find(hasActuals) ?? p.jobs[0]
  const from = new Set<string>()
  const estimates: string[] = []
  const latest = (o: PartOp, key: Key) => {
    for (const j of p.jobs) {
      const x = j.operations.find(x => x.seq === o.seq && x.machine_id === o.machine_id)?.[key]
      if (x !== null && x !== undefined) { from.add(j.job_no); return x }
    }
    return null
  }
  const operations = route.operations.map(o => {
    const setup = latest(o, 'actual_setup_min')
    const cycle = latest(o, 'actual_cycle_min')
    if (setup === null && cycle === null) estimates.push(opNo(o.seq))
    else if (setup === null) estimates.push(`${opNo(o.seq)} setup`)
    else if (cycle === null) estimates.push(`${opNo(o.seq)} cycle`)
    return {
      ...newOp(), name: o.name, machine_id: o.machine_id, program_file_id: o.program_file_id, transfer_qty: o.transfer_qty,
      setup_min: Math.round(setup ?? o.setup_min),
      cycle_min: Math.max(0.01, Math.round((cycle ?? o.cycle_min) * 100) / 100),
    }
  })
  const sources = [...from]
  const note = [
    sources.length === 1 && sources[0] === route.job_no
      ? estimates.length ? `Route and measured times from ${route.job_no}.` : `Route and times from ${route.job_no}, as it really ran.`
      : `Route from ${route.job_no}.${sources.length ? ` Measured times from ${sources.join(' and ')}.` : ''}`,
    estimates.length ? `${estimates.join(', ')} ${estimates.length === 1 ? 'is the estimate' : 'are estimates'}: not run yet.` : '',
    'Check them, then add the job no., quantity and due date.',
  ].filter(Boolean).join(' ')
  offerDraft(
    {
      ...NEW_JOB(), customer: route.customer, part: p.part, revision: route.revision, material: route.material,
      dia_mm: p.dia_mm, length_mm: p.length_mm, operations,
    },
    note,
  )
  location.hash = '#jobs/new'
}

export function PartsPage() {
  const [q, setQ] = useState('')
  const [dia, setDia] = useState(NaN)
  const [length, setLength] = useState(NaN)
  const [parts, setParts] = useState<Part[] | null>(null)
  const [error, setError] = useState('')

  // searches as you type, a moment after the last key
  useEffect(() => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (dia > 0) params.set('dia', String(dia))
    if (length > 0) params.set('length', String(length))
    let live = true // a slow answer to an earlier search must not replace a later one
    const t = setTimeout(() => api<Part[]>(`/parts?${params}`).then(
      p => { if (live) { setParts(p); setError('') } }, (e: Error) => { if (live) setError(e.message) }), 200)
    return () => { live = false; clearTimeout(t) }
  }, [q, dia, length])

  if (error && parts === null) {
    return (
      <Plate>
        <div className="notice">
          <p><span className="label late">Not loaded</span> {error}</p>
          <p>Start it from the <code>backend</code> folder with <code>uv run uvicorn app.main:app --reload --port 8000</code>, then reload this page.</p>
        </div>
      </Plate>
    )
  }

  const searching = q.trim() !== '' || dia > 0 || length > 0
  const jobs = parts?.reduce((s, p) => s + p.jobs.length, 0) ?? 0
  const samples = parts?.some(p => p.jobs.some(j => j.sample))
  return (
    <section className="parts-page" aria-labelledby="parts-h">
      <div className="sec-head">
        <h2 id="parts-h">Part history</h2>
        {parts && <span className="label">{parts.length} {parts.length === 1 ? 'part' : 'parts'} · {jobs} {jobs === 1 ? 'job' : 'jobs'}{searching ? ' found' : ''}</span>}
      </div>
      {samples && (
        <div className="sample" role="note">
          <span className="label">Made-up sample history</span>
          <p>Jobs marked sample are invented, to show how the history reads. Do not quote from their times. Delete them under <a href="#jobs">Jobs</a>; jobs you enter stay.</p>
        </div>
      )}
      <form className="tools search" role="search" onSubmit={e => e.preventDefault()}>
        <label className="field q">
          <span className="label">Search</span>
          <span className="ctl"><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Part, customer, material or job no." autoFocus /></span>
        </label>
        <label className="field">
          <span className="label">Diameter or width</span>
          <span className="ctl"><NumberInput value={dia} onChange={setDia} min={0.1} required={false} /><span className="unit">mm</span></span>
        </label>
        <label className="field">
          <span className="label">Length</span>
          <span className="ctl"><NumberInput value={length} onChange={setLength} min={0.1} required={false} /><span className="unit">mm</span></span>
        </label>
        <p>Every word must match. A size finds parts within 20% of it.</p>
      </form>
      {error && <p className="form-error stale" role="alert">Not searched: {error.replace(/\.$/, '')}. The list below is from the search before.</p>}

      <Plate>
        {parts === null ? (
          <p className="notice">Reading the part history…</p>
        ) : parts.length === 0 ? (
          <p className="notice">
            {searching ? 'No part matches. Try fewer words, or leave the size empty.' : 'No jobs yet. Parts appear here once jobs are entered under Jobs.'}
          </p>
        ) : (
          <ul className="parts">
            {parts.map(p => {
              const made = p.jobs.reduce((s, j) => s + j.good, 0)
              const last = p.jobs.map(j => j.last_logged).filter(Boolean).sort().at(-1)
              return (
                <li key={p.part} className="part" aria-labelledby={`p-${p.jobs[0].job_id}`}>
                  <div className="part-head">
                    <h3 id={`p-${p.jobs[0].job_id}`}>{p.part}</h3>
                    <Size p={p} />
                    <span className="label">
                      {p.jobs.length} {p.jobs.length === 1 ? 'job' : 'jobs'} · {n(made)} made{last ? ` · last on ${fmtDate(last.slice(0, 10))}` : ' · not run yet'}
                    </span>
                    <button className="btn" type="button" onClick={() => newJobFrom(p)}>New job from this</button>
                  </div>
                  {p.files.length > 0 && <Files part={p.part} revision="" files={p.files} />}
                  <table className="records history">
                    <thead>
                      <tr><th>Job</th><th>Customer</th><th>Material</th><th className="num">Made</th><th className="num">Scrap</th><th>Times per operation</th></tr>
                    </thead>
                    <tbody>
                      {p.jobs.map(j => (
                        <tr key={j.job_id}>
                          <th scope="row">
                            <a className="rowkey" href={`#jobs/${j.job_id}`}>{j.job_no}</a>
                            {j.revision && <small> rev {j.revision}</small>}
                            <span className="when">
                              {j.closed ? 'shipped' : 'open'} · <span className="ph">due {fmtDate(j.due_date)}</span>
                              {j.sample && <> · <span className="label ph">sample</span></>}
                            </span>
                          </th>
                          <td>{j.customer}</td>
                          <td>{j.material || '—'}</td>
                          <td className="num">{n(j.good)} <small>of {n(j.quantity)}</small></td>
                          <td className={`num${j.scrap ? '' : ' none'}`}>{j.scrap ? n(j.scrap) : '—'}</td>
                          <td><ul className="op-times">{j.operations.map(o => <OpTimes key={o.seq} o={o} closed={j.closed} />)}</ul></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </li>
              )
            })}
          </ul>
        )}
      </Plate>
    </section>
  )
}
