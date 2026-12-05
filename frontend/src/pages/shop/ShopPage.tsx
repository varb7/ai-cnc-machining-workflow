import { useEffect, useState, type ReactNode } from 'react'
import { api, send } from '../../api'
import { Plate } from '../../components/Plate'
import { TYPE_NAME, type Calendar, type Machine, type Operator } from '../../types'
import { CalendarStrip } from './CalendarStrip'
import { NEW_MACHINE, NEW_OPERATOR, OPTION_NAME, shiftTimes } from './data'
import { MachineForm, OperatorForm } from './forms'

// which record the side panel shows: an existing id, 'new', or nothing
type Open<K> = K | 'new' | null

export function ShopPage() {
  const [machines, setMachines] = useState<Machine[]>([])
  const [operators, setOperators] = useState<Operator[]>([])
  const [calendar, setCalendar] = useState<Calendar | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')
  const [openM, setOpenM] = useState<Open<string>>(null)
  const [openO, setOpenO] = useState<Open<number>>(null)
  const [sample, setSample] = useState(false)

  useEffect(() => {
    Promise.all([
      api<Machine[]>('/machines'),
      api<Operator[]>('/operators'),
      api<Calendar>('/calendar').catch(() => null), // not set yet is a normal state
      api<{ sample: boolean }>('/sample').catch(() => ({ sample: false })),
    ]).then(([m, o, c, s]) => {
      setMachines(m); setOperators(o); setCalendar(c); setSample(s.sample); setState('ready')
    }, (e: Error) => setState(e.message))
  }, [])

  if (state === 'loading') return <Plate><p className="notice">Loading shop data…</p></Plate>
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

  const upsert = <T, K>(list: T[], row: T, key: (r: T) => K) =>
    list.some(r => key(r) === key(row)) ? list.map(r => (key(r) === key(row) ? row : r)) : [...list, row]

  const machine = openM === 'new' ? NEW_MACHINE : machines.find(m => m.id === openM)
  const operator = openO === 'new' ? NEW_OPERATOR : operators.find(o => o.id === openO)
  const shifts = calendar?.shifts_per_day ?? 3
  // closing a panel puts focus back on the row it was opened from
  const refocus = (key: string) => requestAnimationFrame(() =>
    document.querySelector<HTMLButtonElement>(`[data-row="${CSS.escape(key)}"]`)?.focus())
  const closeM = () => { if (openM && openM !== 'new') refocus(`m:${openM}`); setOpenM(null) }
  const closeO = () => { if (openO && openO !== 'new') refocus(`o:${openO}`); setOpenO(null) }

  return (
    <div className="shop">
      {sample && (
        <div className="sample" role="note">
          <span className="label">Made-up sample shop</span>
          <p>These machines, operators and shifts are invented so you can try ShopPlan. Change them to your own shop, then mark it as real.</p>
          <button className="btn" onClick={() => send('/sample', 'DELETE').then(() => setSample(false))}>This is my real shop</button>
        </div>
      )}
      <CalendarStrip calendar={calendar} onSaved={setCalendar} />

      <Section id="machines" title="Machines" count={count(machines, 'machine')}
        onAdd={() => setOpenM('new')} addLabel="Add machine" open={openM !== null}
        panel={machine && (
          <MachineForm key={openM} record={machine} isNew={openM === 'new'} onCancel={closeM}
            onSaved={m => { setMachines(upsert(machines, m, r => r.id).sort((a, b) => a.id.localeCompare(b.id))); setOpenM(m.id) }}
            onDeleted={() => { setMachines(machines.filter(r => r.id !== openM)); setOpenM(null) }} />
        )}>
        {machines.length === 0 ? (
          <p className="notice">No machines yet. Add the first one, or load the made-up sample shop with <code>uv run python -m app.seed</code> in the <code>backend</code> folder.</p>
        ) : (
          <table className="records machines">
            <thead>
              <tr>
                <th>Code</th><th>Name</th><th>Type</th><th>Controller</th>
                <th className="num">Max speed</th><th className="num">Power</th><th className="num">Tools</th>
                <th>Options</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {machines.map(m => (
                <Row key={m.id} rowKey={`m:${m.id}`} selected={openM === m.id} active={m.active} onOpen={() => setOpenM(m.id)}
                  name={m.id} cells={[
                    m.name, TYPE_NAME[m.type], `${m.controller.make === 'fanuc' ? 'Fanuc' : m.controller.make} ${m.controller.model}`,
                    <>{m.spindle.max_rpm.toLocaleString('en')} <small>rpm</small></>,
                    <>{m.spindle.power_kw} <small>kW</small></>,
                    <>{m.tooling.stations}{m.tooling.live_tools && <small> live</small>}</>,
                    m.options.length
                      ? m.options.map((o, i) => <span key={o}>{i > 0 && ', '}<span className="nw">{OPTION_NAME[o] ?? o}</span></span>)
                      : '—',
                  ]} />
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section id="operators" title="Operators" count={count(operators, 'operator')}
        onAdd={() => setOpenO('new')} addLabel="Add operator" open={openO !== null}
        panel={operator && (
          <OperatorForm key={openO} record={operator} isNew={openO === 'new'} shifts={shifts} onCancel={closeO}
            onSaved={o => { setOperators(upsert(operators, o, r => r.id)); setOpenO(o.id) }}
            onDeleted={() => { setOperators(operators.filter(r => r.id !== openO)); setOpenO(null) }} />
        )}>
        {operators.length === 0 ? (
          <p className="notice">No operators yet. Add the people who set up and run the machines.</p>
        ) : (
          <table className="records">
            <thead><tr><th>Name</th><th>Shift</th><th>Can set up</th><th>Status</th></tr></thead>
            <tbody>
              {operators.map(o => (
                <Row key={o.id} rowKey={`o:${o.id}`} selected={openO === o.id} active={o.active} onOpen={() => setOpenO(o.id)}
                  name={o.name} cells={[
                    <>Shift {o.shift}{calendar && o.shift <= calendar.shifts_per_day && <small> {shiftTimes(calendar, o.shift)}</small>}</>,
                    o.setup_types.map(t => TYPE_NAME[t]).join(', ') || '—',
                  ]} />
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  )
}

function count(list: { active: boolean }[], noun: string) {
  const off = list.filter(r => !r.active).length
  return `${list.length} ${noun}${list.length === 1 ? '' : 's'}${off ? ` · ${off} inactive` : ''}`
}

function Section({ id, title, count, addLabel, onAdd, open, panel, children }: {
  id: string; title: string; count: string; addLabel: string; onAdd: () => void
  open: boolean; panel: ReactNode; children: ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-h`}>
      <div className="sec-head">
        <h2 id={`${id}-h`}>{title}</h2>
        <span className="label">{count}</span>
        <button className="btn" onClick={onAdd}>{addLabel}</button>
      </div>
      <Plate className={open ? 'split' : ''}>
        <div className="records-wrap">{children}</div>
        {panel}
      </Plate>
    </section>
  )
}

/** A clickable record row; the first cell is a real button so the keyboard can open it too. */
function Row({ rowKey, name, cells, selected, active, onOpen }: {
  rowKey: string; name: string; cells: ReactNode[]; selected: boolean; active: boolean; onOpen: () => void
}) {
  return (
    <tr className={`${selected ? 'selected' : ''}${active ? '' : ' inactive'}`} onClick={onOpen}>
      <th scope="row"><button type="button" className="rowkey" data-row={rowKey} aria-pressed={selected}>{name}</button></th>
      {cells.map((c, i) => <td key={i}>{c}</td>)}
      {/* only the exception is printed: a blank status means active */}
      <td>{!active && <span className="label">Inactive</span>}</td>
    </tr>
  )
}
