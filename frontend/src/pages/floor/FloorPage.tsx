import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { Plate } from '../../components/Plate'
import { Section } from '../../components/Section'
import type { Floor, Operator, TimeLog } from '../../types'
import { fmtDate, opNo, today } from '../jobs/data'
import { dateOf, fmtTime, fmtWhen, ms } from '../schedule/time'
import { useFresh } from '../../useFresh'
import { EntryForm } from './EntryForm'
import { Dur, Station } from './Station'

const REFRESH_MS = 60_000 // the board follows the floor without a reload

export function FloorPage() {
  const [floor, setFloor] = useState<Floor | null>(null)
  const [operators, setOperators] = useState<Operator[]>([])
  const [entries, setEntries] = useState<TimeLog[]>([])
  const [day, setDay] = useState(today)
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')
  const [stale, setStale] = useState('') // why the last refresh failed, while the board stays up
  const asked = useRef(0)
  const [open, setOpen] = useState<number | 'new' | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now()) // advanced by a timer, so running times count up
  // the server's clock, carried forward by the browser's, so running times count up between loads
  const [offset, setOffset] = useState(0)
  const clock = () => nowMs - offset

  const load = useCallback(() => {
    const ask = ++asked.current // only the latest answer is shown, e.g. after changing the day twice
    return Promise.all([api<Floor>('/floor'), api<Operator[]>('/operators'), api<TimeLog[]>(`/timelogs?day=${day}`)])
      .then(([f, o, e]) => {
        if (ask !== asked.current) return
        const t = Date.now()
        setOffset(t - ms(f.now)); setNowMs(t)
        setFloor(f); setOperators(o); setEntries(e); setState('ready'); setStale('')
      }, (e: Error) => {
        if (ask !== asked.current) return
        // a missed refresh must not take the board away: someone may be typing a count into it
        setStale(e.message); setState(s => (s === 'ready' ? s : e.message))
      })
  }, [day])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const c = setInterval(() => setNowMs(Date.now()), 15_000)
    return () => clearInterval(c)
  }, [])
  useFresh(load, REFRESH_MS)

  if (state === 'loading') return <Plate><p className="notice">Reading the floor…</p></Plate>
  if (state !== 'ready' || !floor) {
    return (
      <Plate>
        <div className="notice">
          <p><span className="label late">Not loaded</span> {state}</p>
          <p>Start it from the <code>backend</code> folder with <code>uv run uvicorn app.main:app --reload --port 8000</code>, then reload this page.</p>
        </div>
      </Plate>
    )
  }

  const busy = floor.machines.filter(m => m.current).length
  const entry = typeof open === 'number' ? entries.find(e => e.id === open) ?? null : null
  const isToday = day === today()
  const done = () => { setOpen(null); load() }

  return (
    <div className="stack floor-page">
      <section aria-labelledby="board-h">
        <div className="sec-head">
          <h2 id="board-h">Machines</h2>
          <span className="label">{busy} of {floor.machines.length} working · as of {fmtTime(floor.now)}</span>
        </div>
        {stale && <p className="form-error stale" role="alert">Not up to date: {stale.replace(/([^.?!])$/, '$1.')} This is the floor as of {fmtTime(floor.now)}.</p>}
        <Plate>
          {floor.machines.length === 0 ? (
            <p className="notice">No active machines. Add them, or mark them active, under <a href="#shop">Shop</a>.</p>
          ) : (
            <ul className="stations">
              {floor.machines.map(m => (
                // keyed on what is on the machine, so a start or stop resets the row's own fields
                <Station key={`${m.id}-${m.current?.id ?? 'idle'}`} m={m} operators={operators} clock={clock} onChanged={load} />
              ))}
            </ul>
          )}
        </Plate>
      </section>

      <Section id="entries" title="Entries"
        count={<>{entries.length} {entries.length === 1 ? 'entry' : 'entries'} · {isToday ? 'today' : fmtDate(day)}</>}
        addLabel="Add entry" onAdd={() => setOpen('new')} open={open === 'new' || entry !== null}
        tools={
          <div className="tools">
            <label className="ctl day">
              <span className="sr">Day</span>
              <input type="date" value={day} max={today()} required onChange={e => { if (e.target.value) { setDay(e.target.value); setOpen(null) } }} />
            </label>
            <p>Click an entry to correct it. Add one that was not logged at the time.</p>
          </div>
        }
        panel={(open === 'new' || entry) && (
          <EntryForm key={open} entry={entry} day={day} machines={floor.machines} operators={operators} onDone={done} onCancel={() => setOpen(null)} />
        )}>
        {entries.length === 0 ? (
          <p className="notice">Nothing logged {isToday ? 'yet today' : `on ${fmtDate(day)}`}.</p>
        ) : (
          <table className="records entries">
            <thead>
              <tr>
                <th>Time</th><th>Machine</th><th>Job</th><th>Kind</th><th>Operator</th>
                <th className="num">Spent</th><th className="num">Good</th><th className="num">Scrap</th><th>Note</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(e => {
                const spent = ((e.end ? ms(e.end) : clock()) - ms(e.start)) / 60_000
                return (
                  <tr key={e.id} className={open === e.id ? 'selected' : ''} onClick={() => setOpen(open === e.id ? null : e.id)}>
                    <td className="nw">{dateOf(e.start) === day ? fmtTime(e.start) : fmtWhen(e.start)}–{e.end ? fmtTime(e.end) : <span className="label">now</span>}</td>
                    <td className="code-cell">{e.machine_id}</td>
                    <th scope="row">
                      <button type="button" className="rowkey" aria-pressed={open === e.id}
                        onClick={ev => { ev.stopPropagation(); setOpen(open === e.id ? null : e.id) }}>
                        {e.job_no} {opNo(e.seq)}
                      </button>
                    </th>
                    <td>{e.kind === 'setup' ? 'Setup' : 'Run'}</td>
                    <td>{e.operator}</td>
                    <td className="num"><Dur min={spent} /></td>
                    <td className="num">{e.good.toLocaleString('en')}</td>
                    <td className="num">{e.scrap ? e.scrap.toLocaleString('en') : '—'}</td>
                    <td className="note-cell">{e.note}</td>
                    <td className="sum">
                      {e.kind === 'setup' ? 'Setup' : 'Run'} on {e.machine_id} · {e.operator} · <Dur min={spent} />
                      {e.kind === 'run' && <> · {e.good.toLocaleString('en')} good{e.scrap > 0 && `, ${e.scrap} scrap`}</>}
                    </td>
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
