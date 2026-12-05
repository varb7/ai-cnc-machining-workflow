import type { JobStatus, Schedule } from '../../types'

/** A working day's width on the chart: the days share the plate's width, within these limits (then it scrolls).
 *  Only working time is drawn: nights and closed days are left out. */
export const DAY_MIN = 96
export const DAY_MAX = 168

// the backend sends the shop's local time without a zone, which Date reads as local
export const ms = (t: string) => new Date(t).getTime()

/** Maps a moment to its x position: inside a working day by its share of that day, between days to the next one's edge. */
export function axis(days: Schedule['days'], dayW: number) {
  const win = days.map(d => [ms(d.start), ms(d.end)])
  const x = (t: number) => {
    for (let i = 0; i < win.length; i++) {
      const [s, e] = win[i]
      if (t < s) return i * dayW
      if (t <= e) return (i + (t - s) / (e - s)) * dayW
    }
    return win.length * dayW
  }
  return { x, width: win.length * dayW }
}

/** "18:38" */
export const fmtTime = (t: string) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** "Sat 5 Dec, 18:38" */
export const fmtWhen = (t: string) =>
  `${new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmtTime(t)}`

export const STATUS: Record<JobStatus, string> = {
  on_time: 'On time', at_risk: 'At risk', late: 'Late', blocked: 'Blocked', finished: 'Finished',
}

/** Calendar date of a local timestamp, comparable with due_date as text. */
export const dateOf = (t: string) => t.slice(0, 10)
