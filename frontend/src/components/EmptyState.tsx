// shortcut: placeholder sketches of each screen, deleted as each page is built
export type Sketch = 'gantt' | 'floor'

// [start %, width %, variant] per lane; drawn without labels because there is no data yet
const LANES: [number, number, string?][][] = [
  [[2, 18], [24, 28, 'ink'], [58, 22]],
  [[0, 8], [10, 30], [46, 34]],
  [[0, 44], [52, 26]],
  [[14, 32], [52, 40]],
  [[0, 14], [20, 50]],
  [[0, 36], [42, 22]],
  [[8, 30], [44, 18, 'ink']],
  [[0, 60], [66, 24]],
]

function Gantt() {
  return (
    <div className="sk-gantt">
      <div className="hd"><span /><div className="days">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</div></div>
      {LANES.map((bars, r) => (
        <div key={r} className="row">
          <div className="name"><i style={{ width: `${40 + (r * 13) % 30}%` }} /></div>
          <div className="lane">
            {bars.map(([left, width, v]) => (
              <span key={left} className={`bar ${v ?? ''}`} style={{ left: `${left}%`, width: `${width}%` }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function Floor() {
  return (
    <div className="sk-floor">
      <span className="key ink" /><span className="key" />
      <span className="count dots" />
      <span className="key" /><span className="key" />
    </div>
  )
}

const SKETCHES = { gantt: Gantt, floor: Floor }

export function EmptyState({ sketch }: { sketch: Sketch }) {
  const Drawing = SKETCHES[sketch]
  return <div aria-hidden="true"><Drawing /></div>
}
