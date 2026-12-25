import { Plate } from '../../components/Plate'
import type { Machine, Schedule } from '../../types'
import { daysBetween, fmtDate, fmtHours } from '../jobs/data'
import { dateOf, fmtWhen } from './time'

/** The Monday of a date's week, YYYY-MM-DD. */
const monday = (d: string) => {
  const t = new Date(`${d}T00:00`)
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7))
  return t.toLocaleDateString('en-CA')
}

/** How full each machine is, week by week: planned hours against the working hours there are. */
export function Load({ plan, machines }: { plan: Schedule; machines: Machine[] }) {
  const thisWeek = monday(dateOf(plan.computed_at))
  const name = (start: string) => {
    const weeks = daysBetween(thisWeek, start) / 7
    return weeks === 0 ? 'This week' : weeks === 1 ? 'Next week' : `From ${fmtDate(start).replace(/^\S+ /, '')}`
  }
  const last = plan.load.reduce<Schedule['load'][number] | null>(
    (a, m) => (m.free_from && (!a?.free_from || m.free_from > a.free_from) ? m : a), null)
  const idle = plan.load.filter(m => !m.free_from).length

  return (
    <section aria-labelledby="load-h">
      <div className="sec-head">
        <h2 id="load-h">Machine load</h2>
        <span className="label">
          {last?.free_from ? <>Busy longest: {last.machine_id}, to {fmtDate(dateOf(last.free_from))}</> : 'Nothing planned'}
          {idle > 0 && last && ` · ${idle} with no work`}
        </span>
        <p className="note">Hours planned against the hours the shop works, setups included.</p>
      </div>
      <Plate>
        <div className="records-wrap">
          <table className="records load">
            <thead>
              <tr>
                <th>Machine</th><th>Free from</th><th className="num">Work planned</th>
                {plan.weeks.map(w => (
                  <th key={w.start}>{name(w.start)} <span className="si">· {fmtHours(w.hours)} h{w.start === thisWeek && ' left'}</span></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plan.load.map(m => (
                <tr key={m.machine_id}>
                  <th scope="row"><span className="code">{m.machine_id}</span> <span className="mname">{machines.find(x => x.id === m.machine_id)?.name}</span></th>
                  <td>{m.free_from ? fmtWhen(m.free_from) : 'Now'}</td>
                  <td className="num">{fmtHours(m.hours)} <small>h</small></td>
                  {m.weeks.map((h, i) => {
                    const pct = Math.round((h / plan.weeks[i].hours) * 100)
                    return (
                      <td key={plan.weeks[i].start}>
                        <span className="fill" title={`${fmtHours(h)} of ${fmtHours(plan.weeks[i].hours)} h`}>
                          <span className="fill-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                          <span className={pct ? '' : 'mute'}>{pct}%</span>
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Plate>
    </section>
  )
}
