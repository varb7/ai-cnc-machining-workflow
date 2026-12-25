import { useEffect, useMemo, useRef, useState } from 'react'
import type { BackplotMove } from '../../types'

type View = { x: number; y: number; w: number; h: number }

// drawn as the part sits in a lathe: Z across (the chuck to the left), the radius up from the axis
const toPath = (pts: BackplotMove['pts']) =>
  pts.map(([x, z], i) => `${i ? 'L' : 'M'}${z},${-x / 2}`).join('')

// framed on the cutting: the rapids out to the turret's park would shrink the part to a speck
function fitOf(all: BackplotMove[]): View {
  const cuts = all.filter(m => m.kind !== 'rapid')
  const moves = cuts.length ? cuts : all
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const m of moves) {
    for (const [x, z] of m.pts) {
      x0 = Math.min(x0, z); x1 = Math.max(x1, z); y0 = Math.min(y0, -x / 2); y1 = Math.max(y1, -x / 2)
    }
  }
  if (!Number.isFinite(x0)) return { x: -50, y: -50, w: 100, h: 60 }
  y1 = Math.max(y1, 0) // keep the axis in view
  const pad = Math.max(x1 - x0, y1 - y0) * 0.06 + 1
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad }
}

/**
 * The tool path. Cuts solid, rapids dashed, threads heavy; a line with a warning prints in late red
 * (its words are in the list beside the program). Wheel or the buttons zoom, dragging pans, a click on
 * a move picks its program line.
 */
export function PathView({ moves, fitKey, line, flagged, onPick }: {
  moves: BackplotMove[]; fitKey: unknown; line: number | null; flagged: Set<number>
  onPick: (line: number) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const fit = useMemo(() => fitOf(moves), [moves])
  // null until the reader zooms or pans: the frame then follows whatever is drawn
  const [picked, setView] = useState<View | null>(null)
  const view = picked ?? fit
  const latestFit = useRef(fit)
  useEffect(() => { latestFit.current = fit })
  const drag = useRef<{ px: number; py: number; v: View; moved: boolean } | null>(null)

  // a new program, machine or example is framed afresh; an edit keeps the zoom the reader chose
  const [framed, setFramed] = useState(fitKey)
  if (framed !== fitKey) { setFramed(fitKey); setView(null) }

  const unitsPerPx = () => {
    const m = svg.current?.getScreenCTM()
    return m ? 1 / m.a : 1
  }
  const toSvg = (cx: number, cy: number) => {
    const m = svg.current?.getScreenCTM()
    if (!m) return { x: 0, y: 0 }
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }
  const zoom = (k: number, at?: { x: number; y: number }) => setView(prev => {
    const v = prev ?? latestFit.current
    const c = at ?? { x: v.x + v.w / 2, y: v.y + v.h / 2 }
    return { x: c.x - (c.x - v.x) * k, y: c.y - (c.y - v.y) * k, w: v.w * k, h: v.h * k }
  })

  // the wheel needs a listener that may cancel the page scroll, which React's onWheel cannot
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom(e.deltaY > 0 ? 1.18 : 1 / 1.18, toSvg(e.clientX, e.clientY))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const bad = (m: BackplotMove) => flagged.has(m.line)
  const cls = (m: BackplotMove) => `mv ${m.kind}${bad(m) ? ' bad' : ''}${m.line === line ? ' sel' : ''}`
  const axis = { x0: fit.x - fit.w, x1: fit.x + 2 * fit.w }

  return (
    <div className="bp-draw">
      <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet"
        className={line !== null && moves.some(m => m.line === line) ? 'has-sel' : ''}
        role="img" aria-label={`Tool path, ${moves.length} moves. The program lines are listed beside it.`}
        onPointerDown={e => {
          if (e.button !== 0) return
          drag.current = { px: e.clientX, py: e.clientY, v: view, moved: false }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          const dx = e.clientX - d.px, dy = e.clientY - d.py
          if (!d.moved && Math.hypot(dx, dy) < 4) return
          d.moved = true
          const k = unitsPerPx()
          setView({ ...d.v, x: d.v.x - dx * k, y: d.v.y - dy * k })
        }}
        onPointerCancel={() => { drag.current = null }}
        onPointerUp={e => {
          const d = drag.current
          drag.current = null
          if (d && !d.moved) {
            const hit = document.elementsFromPoint(e.clientX, e.clientY)
              .find(el => el instanceof SVGElement && el.dataset.line)
            if (hit instanceof SVGElement) onPick(Number(hit.dataset.line))
          }
        }}>
        <line className="bp-axis" x1={axis.x0} x2={axis.x1} y1={0} y2={0} />
        {moves.map((m, i) => <path key={i} className={cls(m)} d={toPath(m.pts)} />)}
        {/* wide, invisible copies make thin lines easy to click */}
        <g className="hits">
          {moves.map((m, i) => (
            <path key={i} d={toPath(m.pts)} data-line={m.line}>
              <title>Line {m.line} · {m.kind} · {m.seconds.toFixed(1)} s</title>
            </path>
          ))}
        </g>
      </svg>
      <div className="bp-zoom">
        <button className="btn quiet" type="button" onClick={() => zoom(1 / 1.5)}>Zoom in</button>
        <button className="btn quiet" type="button" onClick={() => zoom(1.5)}>Zoom out</button>
        <button className="btn quiet" type="button" onClick={() => setView(null)}>Fit</button>
      </div>
    </div>
  )
}
