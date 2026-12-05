import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Machine, PlannedJob, Schedule } from '../../types'
import { OP_STATUS, opNo } from '../jobs/data'
import { DAY_MAX, DAY_MIN, STATUS, axis, fmtWhen, ms } from './time'

type Props = {
  plan: Schedule; machines: Machine[]; shifts: number
  jobs: Map<number, PlannedJob>; selected: number | null; onSelect: (jobId: number) => void
}

// one character of the bars' 11px mono caps (0.6em advance + 0.08em tracking), rounded up
const CH = 7.6

/** One lane per machine across the working days; idle time prints as the dot matrix. */
export function Chart({ plan, machines, shifts, jobs, selected, onSelect }: Props) {
  // the days share the width the chart is given; below DAY_MIN it scrolls sideways
  const root = useRef<HTMLDivElement>(null)
  const [avail, setAvail] = useState(0)
  useLayoutEffect(() => {
    const wrap = root.current?.parentElement
    if (!wrap) return
    const ro = new ResizeObserver(() => setAvail(wrap.clientWidth))
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [])
  const nameW = avail && avail < 600 ? 76 : 148
  const dayW = Math.min(DAY_MAX, Math.max(DAY_MIN, Math.floor((avail - nameW) / Math.max(plan.days.length, 1))))
  const { x, width } = axis(plan.days, dayW)
  const now = x(ms(plan.computed_at))
  const sel = selected === null ? null : jobs.get(selected)
  // the end of the due day, drawn for the selected job (between days it lands on the next day's edge)
  // (a job already past due has no line: its due day is off the chart's left edge)
  const dueMs = sel ? ms(`${sel.due_date}T00:00`) + 86_400_000 : 0
  const due = sel && plan.days.length && dueMs > ms(plan.days[0].start) ? x(dueMs) : null

  return (
    <div ref={root} className={`chart${nameW < 148 ? ' compact' : ''}`}
      style={{ '--w': `${width}px`, '--day': `${dayW}px`, '--name': `${nameW}px` } as CSSProperties}>
      <div className="ch-row ch-head">
        <div className="ch-name label">Machine</div>
        <div className="ch-days">
          {plan.days.map((d, i) => {
            const day = new Date(d.start)
            const first = i === 0 || day.getDate() === 1
            return (
              <div key={d.start} className={`ch-day${day.getDay() === 1 ? ' week' : ''}${i === 0 ? ' today' : ''}`}>
                <span className="label">
                  {day.toLocaleDateString('en-GB', { weekday: 'short' })} {day.getDate()}
                  {first && <> {day.toLocaleDateString('en-GB', { month: 'short' })}</>}
                </span>
              </div>
            )
          })}
          <span className="now-tag label" style={{ left: now }}>Now</span>
        </div>
      </div>

      <div className="ch-body">
        {machines.map(m => {
          const ops = plan.operations.filter(o => o.machine_id === m.id)
          return (
            <div key={m.id} className="ch-row">
              <div className="ch-name">
                <span className="code">{m.id}</span>
                <span className="mname">{m.name}</span>
              </div>
              <div className="lane">
                {ops.map(o => {
                  const job = jobs.get(o.job_id)
                  const left = x(ms(o.start))
                  const w = Math.max(x(ms(o.end)) - left, 4)
                  const flag = job?.status === 'late' || job?.status === 'at_risk' ? job.status : ''
                  // the colour never shows without its whole word: drop the op code first, then the colour
                  const word = flag ? STATUS[flag] : ''
                  const room = w - 20 // padding, borders and the knockout's own padding
                  const fits = (chars: number) => chars * CH <= room
                  const show = !flag ? 'op' : fits(opNo(o.seq).length + 3 + word.length) ? 'both' : fits(word.length) ? 'word' : 'op'
                  const mark = show === 'op' ? '' : flag
                  const cls = ['bar', o.status, mark, selected === o.job_id ? 'sel' : selected !== null ? 'fade' : ''].join(' ')
                  return (
                    <button key={`${o.job_id}-${o.seq}`} type="button" className={cls} style={{ left, width: w }}
                      aria-pressed={selected === o.job_id} onClick={() => onSelect(o.job_id)}
                      aria-label={`${o.job_no} ${opNo(o.seq)} on ${m.id}, ${fmtWhen(o.start)} to ${fmtWhen(o.end)}, ${OP_STATUS[o.status].toLowerCase()}${flag ? `, job ${STATUS[flag].toLowerCase()}` : ''}`}
                      title={`${o.job_no} ${opNo(o.seq)}${o.name ? ` · ${o.name}` : ''}\n${fmtWhen(o.start)} – ${fmtWhen(o.end)}`}>
                      <span className="jn">{o.job_no}</span>
                      <span className="op">
                        {show === 'word' ? <b>{word}</b> : <>{opNo(o.seq)}{show === 'both' && <b> · {word}</b>}</>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
        <div className="marks" aria-hidden="true">
          <i className="past" style={{ width: now }} />
          {plan.days.map((d, i) => (
            <i key={d.start} className={`dayline${new Date(d.start).getDay() === 1 ? ' week' : ''}`} style={{ left: i * dayW }}>
              {Array.from({ length: shifts - 1 }, (_, k) => <i key={k} className="shiftline" style={{ left: ((k + 1) / shifts) * dayW }} />)}
            </i>
          ))}
          <i className="nowline" style={{ left: now }} />
          {due !== null && due <= width && <i className="dueline" style={{ left: due }}><span className="label">Due</span></i>}
        </div>
      </div>
    </div>
  )
}
