import { lazy, Suspense, useMemo, useRef, useState, useEffect, type ReactNode } from 'react'
import type { BackplotProblem, BackplotResult, Machine } from '../../types'
import { fmtDur, keep } from './format'
import { PathView } from './PathView'

const Turned3D = lazy(() => import('./Turned3D'))
const VIEW = 'shopplan.backplot.view' // side or 3d, kept between visits

const LINE_PX = 20 // the editor's line height; the gutter and the highlight band follow it
const LEVEL = { error: 'Error', warning: 'Warning', note: 'Note' } as const
const tool = (n: number) => (n ? `T${String(n).padStart(2, '0')}` : 'No tool')

/** A plain textarea with line numbers beside it and a band on the picked line. */
function Editor({ value, onChange, line, flagged, onCaret }: {
  value: string; onChange?: (v: string) => void; line: number | null; flagged: Set<number>
  onCaret: (line: number) => void
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const [top, setTop] = useState(0)
  const count = Math.max(1, value.split('\n').length)
  const caret = () => {
    const el = area.current
    if (el) onCaret(el.value.slice(0, el.selectionStart).split('\n').length)
  }
  // a line picked in the drawing or the list scrolls into view
  useEffect(() => {
    const el = area.current
    if (!el || line === null) return
    const y = (line - 1) * LINE_PX
    if (y < el.scrollTop || y > el.scrollTop + el.clientHeight - LINE_PX * 2) el.scrollTop = y - el.clientHeight / 3
  }, [line])

  return (
    <div className="bp-editor">
      <div className="bp-gutter" aria-hidden="true">
        <div style={{ transform: `translateY(${-top}px)` }}>
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={flagged.has(i + 1) ? 'bad' : undefined}>{i + 1}</span>
          ))}
        </div>
      </div>
      <div className="bp-text">
        {line !== null && line <= count && (
          <i className="bp-band" style={{ top: (line - 1) * LINE_PX - top + 8 }} aria-hidden="true" />
        )}
        <textarea ref={area} value={value} spellCheck={false} wrap="off" aria-label="Program" readOnly={!onChange}
          placeholder={'Paste a Fanuc lathe program here, for example\n\nG0 X50. Z2.\nG1 Z-30. F0.2'}
          onChange={e => onChange?.(e.target.value)} onScroll={e => setTop(e.currentTarget.scrollTop)}
          onClick={caret} onKeyUp={caret} />
      </div>
    </div>
  )
}

function Problems({ list, onPick }: { list: BackplotProblem[]; onPick: (line: number) => void }) {
  if (!list.length) return null
  return (
    <ul className="bp-problems" aria-label="What the backplot found">
      {list.map((p, i) => (
        <li key={i} className={p.level}>
          {p.line
            ? <button type="button" className="label" onClick={() => onPick(p.line)}>Line {p.line}</button>
            : <span className="label">Program</span>}
          <span className={`label lv ${p.level}`}>{LEVEL[p.level]}</span>
          <span className="txt">{p.text}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * The program beside its backplot: the two columns of the Backplot tab, and of the viewer an
 * operation's program opens in. Without onChange the program is read only.
 */
export function Workspace({ program, onChange, result, state, machine, fitKey, bar, empty }: {
  program: string; onChange?: (p: string) => void; result: BackplotResult | null
  state: 'idle' | 'drawing' | 'ready' | { error: string }; machine?: Machine; fitKey: unknown
  bar?: ReactNode; empty: string
}) {
  const [picked, setLine] = useState<number | null>(null)
  // deleting or pasting over lines can leave the picked one past the end
  const line = picked !== null && picked <= program.split('\n').length ? picked : null
  const [view, setView] = useState(() => (localStorage.getItem(VIEW) === '3d' ? '3d' : 'side'))
  const pickView = (v: 'side' | '3d') => { setView(v); keep(VIEW, v) }
  const flagged = useMemo(
    () => new Set((result?.problems ?? []).filter(p => p.level !== 'note' && p.line).map(p => p.line)),
    [result],
  )
  // a new program starts with nothing picked
  const [seen, setSeen] = useState(fitKey)
  if (seen !== fitKey) { setSeen(fitKey); setLine(null) }
  const shown = program.trim() ? result : null
  const text = (n: number) => program.split('\n')[n - 1]?.trim() ?? ''
  const lineMoves = shown && line !== null ? shown.moves.filter(m => m.line === line) : []

  return (
    <>
      <section className="bp-program" aria-label="Program">
        {bar}
        <Editor value={program} onChange={onChange} line={line} flagged={flagged} onCaret={setLine} />
        {shown && <Problems list={shown.problems} onPick={setLine} />}
      </section>

      <section className="bp-view" aria-label="Backplot">
        {typeof state === 'object' && <p className="form-error" role="alert">{state.error}</p>}
        {shown ? (
          <>
            <p className="bp-sum" role="status">
              <span>
                Cycle time {!shown.complete && 'at least '}<strong>{fmtDur(shown.total_s)}</strong> for one run
                {!shown.complete && <span className="label late"> Incomplete</span>}
              </span>
              <span>cutting {fmtDur(shown.cut_s)}</span>
              <span>rapids {fmtDur(shown.rapid_s)}</span>
              {shown.other_s > 0 && <span>tool changes and dwells {fmtDur(shown.other_s)}</span>}
              {state === 'drawing' && <span className="label">Drawing…</span>}
            </p>
            <div className="seg bp-views" role="group" aria-label="View">
              <button type="button" aria-pressed={view === 'side'} onClick={() => pickView('side')}>Side view</button>
              <button type="button" aria-pressed={view === '3d'} onClick={() => pickView('3d')}>3D</button>
            </div>
            {view === 'side'
              ? <PathView moves={shown.moves} fitKey={`${fitKey}|${shown.machine_id}`} line={line} flagged={flagged} onPick={setLine} />
              : <Suspense fallback={<div className="bp-draw bp-3d none"><p><span>Loading the 3D view…</span></p></div>}>
                <Turned3D moves={shown.moves} line={line} flagged={flagged} />
              </Suspense>}
            <div className="bp-foot">
              <p className="bp-line">
                {line !== null
                  ? <>
                    <span className="label">Line {line}</span> <code>{text(line) || 'empty line'}</code>{' '}
                    {lineMoves.length > 0
                      ? <span>{lineMoves.length === 1 ? lineMoves[0].kind : `${lineMoves.length} moves`} · {fmtDur(lineMoves.reduce((a, m) => a + m.seconds, 0))}</span>
                      : <span className="mute">moves nothing</span>}
                  </>
                  : <span className="mute">Click a line of the path, or of the program, to see one against the other.</span>}
              </p>
              <ul className="bp-legend" aria-label="Key">
                <li><svg viewBox="0 0 24 8" aria-hidden="true"><path className="mv cut" d="M0,4H24" /></svg>Cut</li>
                <li><svg viewBox="0 0 24 8" aria-hidden="true"><path className="mv rapid" d="M0,4H24" /></svg>Rapid</li>
                <li><svg viewBox="0 0 24 8" aria-hidden="true"><path className="mv thread" d="M0,4H24" /></svg>Thread</li>
                <li><svg viewBox="0 0 24 8" aria-hidden="true"><path className="mv cut bad" d="M0,4H24" /></svg>A line with a warning</li>
              </ul>
            </div>
            {shown.tools.length > 0 && (
              <table className="bp-tools">
                <thead><tr><th className="label">Tool</th><th className="label num">Cutting</th><th className="label num">Rapids</th></tr></thead>
                <tbody>
                  {shown.tools.map(t => (
                    <tr key={t.tool}><td>{tool(t.tool)}</td><td className="num">{fmtDur(t.cut_s)}</td><td className="num">{fmtDur(t.rapid_s)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="hint">
              Timed on {machine ? machine.id : 'this machine'}: rapids at {(machine?.motion.rapid_mm_min ?? 0) / 1000} m/min,
              {' '}{machine?.motion.tool_change_s} s a tool change, set under <a href={`#shop`}>Shop</a>. The machine's own timer
              {' '}will differ a little: it also speeds up and slows down between moves.
            </p>
          </>
        ) : (
          <div className="bp-empty">
            <p><span>{state === 'drawing' ? 'Drawing…' : empty}</span></p>
          </div>
        )}
      </section>
    </>
  )
}
