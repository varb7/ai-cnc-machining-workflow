import { useEffect, useState, type ReactNode } from 'react'
import { api, send } from '../../api'
import { Plate } from '../../components/Plate'
import { Section } from '../../components/Section'
import { TYPE_NAME, type Calendar, type Machine, type Operator, type Template, type TemplateKind, type Tool } from '../../types'
import { CalendarStrip } from './CalendarStrip'
import { NEW_MACHINE, NEW_OPERATOR, NEW_TOOL, OPTION_NAME, TOOL_KIND, shiftTimes } from './data'
import { MachineForm, OperatorForm, ToolForm } from './forms'
import { TemplateForm } from './TemplateForm'

// which record the side panel shows: an existing id, 'new', or nothing
type Open<K> = K | 'new' | null

export function ShopPage() {
  const [machines, setMachines] = useState<Machine[]>([])
  const [operators, setOperators] = useState<Operator[]>([])
  const [calendar, setCalendar] = useState<Calendar | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')
  const [openM, setOpenM] = useState<Open<string>>(null)
  const [openO, setOpenO] = useState<Open<number>>(null)
  const [tools, setTools] = useState<Tool[]>([])
  const [openTool, setOpenTool] = useState<Open<string>>(null)
  const [sample, setSample] = useState(false)
  const [templates, setTemplates] = useState<Template[]>([])
  const [openT, setOpenT] = useState<TemplateKind | null>(null)

  useEffect(() => {
    Promise.all([
      api<Machine[]>('/machines'),
      api<Operator[]>('/operators'),
      api<Calendar>('/calendar').catch(() => null), // not set yet is a normal state
      api<{ sample: boolean }>('/sample').catch(() => ({ sample: false })),
      api<Template[]>('/templates'),
      api<Tool[]>('/tools'),
    ]).then(([m, o, c, s, t, tl]) => {
      setMachines(m); setOperators(o); setCalendar(c); setSample(s.sample); setTemplates(t); setTools(tl); setState('ready')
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
  const tool = openTool === 'new' ? NEW_TOOL : tools.find(t => t.id === openTool)
  const closeTool = () => { if (openTool && openTool !== 'new') refocus(`tool:${openTool}`); setOpenTool(null) }
  const template = templates.find(t => t.kind === openT)
  const closeT = () => { if (openT) refocus(`t:${openT}`); setOpenT(null) }

  return (
    <div className="stack">
      {sample && (
        <div className="sample" role="note">
          <span className="label">Made-up sample shop</span>
          <p>These machines, operators, tools and shifts are invented so you can try ShopPlan. Change them to your own shop, then mark it as real.</p>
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

      <Section id="tools" title="Tools" count={count(tools, 'tool')}
        onAdd={() => setOpenTool('new')} addLabel="Add tool" open={openTool !== null}
        panel={tool && (
          <ToolForm key={openTool} record={tool} isNew={openTool === 'new'} onCancel={closeTool}
            onSaved={t => { setTools(upsert(tools, t, r => r.id).sort((a, b) => a.id.localeCompare(b.id))); setOpenTool(t.id) }}
            onDeleted={() => { setTools(tools.filter(r => r.id !== openTool)); setOpenTool(null) }} />
        )}>
        {tools.length === 0 ? (
          <p className="notice">No tools yet. Add the holders, drills and cutters the shop has in stock.</p>
        ) : (
          <table className="records tools-list">
            <thead>
              <tr>
                <th>Code</th><th>Description</th><th>Does</th><th>Insert</th><th className="num">Size</th>
                <th>Used on</th><th className="num">In stock</th><th>Location</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {tools.map(t => (
                <Row key={t.id} rowKey={`tool:${t.id}`} selected={openTool === t.id} active={t.active} onOpen={() => setOpenTool(t.id)}
                  name={t.id} cells={[
                    t.description, TOOL_KIND[t.kind], t.insert || '—',
                    t.size_mm === null ? '—' : <>{t.size_mm} <small>mm</small></>,
                    t.used_on.map(u => TYPE_NAME[u]).join(', '),
                    t.quantity || <span className="label late">None</span>, t.location || '—',
                  ]} />
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section id="templates" title="Part templates" count={`${templates.length} templates · ${templates.filter(t => t.changed).length} changed by the shop`}
        open={openT !== null}
        panel={template && (
          <TemplateForm key={openT} record={template} onCancel={closeT}
            onSaved={t => setTemplates(templates.map(r => (r.kind === t.kind ? t : r)))} />
        )}>
        <table className="records templates">
          <thead><tr><th>Template</th><th>Sizes asked</th><th>Usual route</th><th className="num">Setup</th><th>Status</th></tr></thead>
          <tbody>
            {templates.map(t => (
              <tr key={t.kind} className={openT === t.kind ? 'selected' : ''} onClick={() => setOpenT(t.kind)}>
                <th scope="row"><button type="button" className="rowkey" data-row={`t:${t.kind}`} aria-pressed={openT === t.kind}>{t.name}</button></th>
                <td className="sizes">{t.dims.map(d => d.label[0].toLowerCase() + d.label.slice(1)).join(', ')}</td>
                <td><span className="route">{t.route.map((o, i) => <span key={i} className="chip">{TYPE_NAME[o.machine_type]}</span>)}</span></td>
                <td className="num">{t.route.reduce((s, o) => s + o.setup_min, 0)} <small>min</small></td>
                {/* only the exception is printed: a blank means the built-in route */}
                <td>{t.changed && <span className="label">Changed</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </div>
  )
}

function count(list: { active: boolean }[], noun: string) {
  const off = list.filter(r => !r.active).length
  return `${list.length} ${noun}${list.length === 1 ? '' : 's'}${off ? ` · ${off} inactive` : ''}`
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
