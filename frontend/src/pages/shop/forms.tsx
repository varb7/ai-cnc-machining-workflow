import { useState, type FormEvent } from 'react'
import { send } from '../../api'
import { usePanelFocus, useSubmit } from '../../panel'
import { TYPE_NAME, type Machine, type MachineType, type Operator, type Tool, type ToolKind } from '../../types'
import { OPTION_NAME, TOOL_KIND, TOOL_SIZE } from './data'
import { CheckSet, Field, FormActions, NumberInput } from './fields'

const ENVELOPE: Record<'lathe' | 'mill', [key: string, label: string][]> = {
  lathe: [['max_turn_dia', 'Max turning dia'], ['max_turn_len', 'Max turning length'], ['bar_capacity', 'Bar capacity']],
  mill: [['x', 'X travel'], ['y', 'Y travel'], ['z', 'Z travel']],
}
const OPTIONS = {
  lathe: ['bar_feeder', 'c_axis', 'y_axis', 'sub_spindle', 'tailstock'],
  mill: ['4th_axis', '5th_axis', 'probe', 'through_spindle_coolant'],
}
// shortcut: Fanuc only, as programs are Fanuc-first (PLANNING.md R4); add makes and dialects with their post-processors
const MAKES: Record<string, string> = { fanuc: 'Fanuc' }
const DIALECTS: Record<string, string> = { fanuc_t: 'Fanuc lathe (T)', fanuc_m: 'Fanuc mill (M)' }
const family = (t: MachineType) => (t === 'lathe' ? 'lathe' : 'mill')

/** Options for a select of internal values, keeping a stored value that has no label yet. */
const choices = (labels: Record<string, string>, current: string) =>
  Object.entries({ ...(current in labels || !current ? {} : { [current]: current }), ...labels })
    .map(([v, l]) => <option key={v} value={v}>{l}</option>)

type Props<T> = {
  record: T; isNew: boolean; onSaved: (r: T) => void; onDeleted: () => void; onCancel: () => void
}

export function MachineForm({ record, isNew, onSaved, onDeleted, onCancel }: Props<Machine>) {
  const [m, setM] = useState(record)
  const [stored, setStored] = useState(record) // what the backend holds; the status switch sends only this
  const { form, heading } = usePanelFocus(isNew)
  const { busy, error, run } = useSubmit(form)
  const fam = family(m.type)
  const set = (patch: Partial<Machine>) => setM(prev => ({ ...prev, ...patch }))
  const path = `/machines/${encodeURIComponent(m.id)}`

  const save = () => run(async () => {
    const envelope = Object.fromEntries(
      ENVELOPE[fam].map(([k]) => [k, m.envelope[k]]).filter(([, v]) => v != null && !Number.isNaN(v)),
    )
    const { id, ...fields } = { ...m, envelope }
    const saved = await send<Machine>(isNew ? '/machines' : path, isNew ? 'POST' : 'PUT',
      isNew ? { id: id.trim(), ...fields } : fields)
    setM(saved); setStored(saved); onSaved(saved)
  })
  const toggleActive = () => run(async () => {
    const { id: _, ...fields } = stored
    const saved = await send<Machine>(path, 'PUT', { ...fields, active: !stored.active })
    setStored(saved); set({ active: saved.active }); onSaved(saved) // unsaved edits in the form stay unsaved
  })
  const remove = () => run(async () => { await send(path, 'DELETE'); onDeleted() })

  const setType = (type: MachineType) =>
    set({ type, controller: { ...m.controller, dialect: type === 'lathe' ? 'fanuc_t' : 'fanuc_m' } })

  return (
    <form ref={form} className="panel" aria-label={isNew ? 'New machine' : `Machine ${m.id}`}
      onSubmit={(e: FormEvent) => { e.preventDefault(); save() }}>
      <div className="panel-head">
        <h3 ref={heading} tabIndex={-1}>{isNew ? 'New machine' : stored.name}</h3>
        {!isNew && <span className="label">{m.id}{stored.active ? '' : ' · Inactive'}</span>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}

      <fieldset>
        <Field label="Code">
          <input name="id" value={m.id} onChange={e => set({ id: e.target.value })} disabled={!isNew}
            required maxLength={20} placeholder="L-5" autoFocus={isNew} />
        </Field>
        <Field label="Name"><input name="name" value={m.name} onChange={e => set({ name: e.target.value })} required /></Field>
        <Field label="Type">
          <select name="type" value={m.type} onChange={e => setType(e.target.value as MachineType)}>
            {(Object.keys(TYPE_NAME) as MachineType[]).map(t => <option key={t} value={t}>{TYPE_NAME[t]}</option>)}
          </select>
        </Field>
      </fieldset>

      <fieldset>
        <legend className="label">Controller</legend>
        <Field label="Make">
          <select name="controller.make" value={m.controller.make} onChange={e => set({ controller: { ...m.controller, make: e.target.value } })}>
            {choices(MAKES, m.controller.make)}
          </select>
        </Field>
        <Field label="Model"><input name="controller.model" value={m.controller.model} onChange={e => set({ controller: { ...m.controller, model: e.target.value } })} required placeholder="0i-TF" /></Field>
        <Field label="Program format" wide>
          <select name="controller.dialect" value={m.controller.dialect} onChange={e => set({ controller: { ...m.controller, dialect: e.target.value } })}>
            {choices(DIALECTS, m.controller.dialect)}
          </select>
        </Field>
        <Field label="A length with no decimal point" wide>
          <select name="controller.calculator_input" value={m.controller.calculator_input ? 'mm' : 'thou'}
            onChange={e => set({ controller: { ...m.controller, calculator_input: e.target.value === 'mm' } })}>
            <option value="mm">is in mm: X50 is 50 mm</option>
            <option value="thou">is in thousandths: X50 is 0.050 mm (Fanuc's factory setting)</option>
          </select>
        </Field>
      </fieldset>

      <fieldset>
        <legend className="label">Timing for the backplot</legend>
        <Field label="Rapid rate" unit="m/min">
          <NumberInput name="motion.rapid_mm_min" step="0.1" min={0.1} value={m.motion.rapid_mm_min / 1000}
            onChange={n => set({ motion: { ...m.motion, rapid_mm_min: Math.round(n * 1000) } })} />
        </Field>
        <Field label="Tool change" unit="s">
          <NumberInput name="motion.tool_change_s" min={0.1} value={m.motion.tool_change_s} onChange={n => set({ motion: { ...m.motion, tool_change_s: n } })} />
        </Field>
        <p className="hint wide">Typical values until you time your own machine: they set how long rapid moves and tool changes take in a backplot.</p>
      </fieldset>

      <fieldset>
        <legend className="label">Spindle and tools</legend>
        <Field label="Max speed" unit="rpm"><NumberInput name="spindle.max_rpm" step="1" min={1} value={m.spindle.max_rpm} onChange={n => set({ spindle: { ...m.spindle, max_rpm: n } })} /></Field>
        <Field label="Power" unit="kW"><NumberInput name="spindle.power_kw" min={0.1} value={m.spindle.power_kw} onChange={n => set({ spindle: { ...m.spindle, power_kw: n } })} /></Field>
        <Field label={fam === 'lathe' ? 'Turret stations' : 'Magazine pockets'}>
          <NumberInput name="tooling.stations" step="1" min={1} value={m.tooling.stations} onChange={n => set({ tooling: { ...m.tooling, stations: n } })} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={m.tooling.live_tools} onChange={e => set({ tooling: { ...m.tooling, live_tools: e.target.checked } })} />
          Live tools
        </label>
      </fieldset>

      <fieldset>
        <legend className="label">Working envelope</legend>
        {ENVELOPE[fam].map(([k, label]) => (
          <Field key={k} label={label} unit="mm">
            <NumberInput name={'envelope.' + k} required={false} min={0} value={m.envelope[k] ?? NaN} onChange={n => set({ envelope: { ...m.envelope, [k]: n } })} />
          </Field>
        ))}
      </fieldset>

      <fieldset>
        <legend className="label">Options</legend>
        <CheckSet
          options={[...new Set([...OPTIONS[fam], ...m.options])]} labels={OPTION_NAME}
          value={m.options} onChange={options => set({ options })}
        />
      </fieldset>

      <FormActions isNew={isNew} toggle={stored.active ? 'Mark inactive' : 'Mark active'} instead="mark it inactive"
        busy={busy} what={m.id} onCancel={onCancel} onToggle={toggleActive} onDelete={remove} />
    </form>
  )
}

export function OperatorForm({ record, isNew, shifts, onSaved, onDeleted, onCancel }:
  Props<Operator> & { shifts: number }) {
  const [o, setO] = useState(record)
  const [stored, setStored] = useState(record)
  const { form, heading } = usePanelFocus(isNew)
  const { busy, error, run } = useSubmit(form)
  const body = (r: Operator, active = r.active) =>
    ({ name: r.name.trim(), shift: r.shift, setup_types: r.setup_types, active })

  const save = () => run(async () => {
    const saved = await send<Operator>(isNew ? '/operators' : `/operators/${o.id}`, isNew ? 'POST' : 'PUT', body(o))
    setO(saved); setStored(saved); onSaved(saved)
  })
  const toggleActive = () => run(async () => {
    const saved = await send<Operator>(`/operators/${o.id}`, 'PUT', body(stored, !stored.active))
    setStored(saved); setO(prev => ({ ...prev, active: saved.active })); onSaved(saved)
  })
  const remove = () => run(async () => { await send(`/operators/${o.id}`, 'DELETE'); onDeleted() })
  const shiftNos = Array.from({ length: Math.max(shifts, o.shift) }, (_, i) => i + 1)

  return (
    <form ref={form} className="panel" aria-label={isNew ? 'New operator' : `Operator ${stored.name}`}
      onSubmit={(e: FormEvent) => { e.preventDefault(); save() }}>
      <div className="panel-head">
        <h3 ref={heading} tabIndex={-1}>{isNew ? 'New operator' : stored.name}</h3>
        {!isNew && !stored.active && <span className="label">Inactive</span>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <fieldset>
        <Field label="Name" wide>
          <input name="name" value={o.name} onChange={e => setO({ ...o, name: e.target.value })} required autoFocus={isNew} />
        </Field>
        <Field label="Shift">
          <select name="shift" value={o.shift} onChange={e => setO({ ...o, shift: Number(e.target.value) })}>
            {shiftNos.map(n => <option key={n} value={n}>Shift {n}</option>)}
          </select>
        </Field>
      </fieldset>
      <fieldset>
        <legend className="label">Can set up</legend>
        <CheckSet options={Object.keys(TYPE_NAME) as MachineType[]} labels={TYPE_NAME}
          value={o.setup_types} onChange={setup_types => setO({ ...o, setup_types })} />
      </fieldset>
      <FormActions isNew={isNew} toggle={stored.active ? 'Mark inactive' : 'Mark active'} instead="mark them inactive"
        busy={busy} what={stored.name} onCancel={onCancel} onToggle={toggleActive} onDelete={remove} />
    </form>
  )
}

export function ToolForm({ record, isNew, onSaved, onDeleted, onCancel }: Props<Tool>) {
  const [t, setT] = useState(record)
  const [stored, setStored] = useState(record)
  const { form, heading } = usePanelFocus(isNew)
  const { busy, error, run } = useSubmit(form)
  const set = (patch: Partial<Tool>) => setT(prev => ({ ...prev, ...patch }))
  const path = `/tools/${encodeURIComponent(record.id)}`
  const sized = TOOL_SIZE[t.kind]
  const body = (r: Tool, active = r.active) => ({
    description: r.description.trim(), kind: r.kind, used_on: r.used_on, insert: r.insert.trim(),
    size_mm: TOOL_SIZE[r.kind] ? r.size_mm : null, quantity: r.quantity, location: r.location.trim(), active,
  })

  const save = () => run(async () => {
    if (!t.used_on.length) throw new Error('Tick at least one machine type it is used on.')
    const saved = await send<Tool>(isNew ? '/tools' : path, isNew ? 'POST' : 'PUT',
      isNew ? { id: t.id.trim(), ...body(t) } : body(t))
    setT(saved); setStored(saved); onSaved(saved)
  })
  const toggleActive = () => run(async () => {
    const saved = await send<Tool>(path, 'PUT', body(stored, !stored.active))
    setStored(saved); set({ active: saved.active }); onSaved(saved)
  })
  const remove = () => run(async () => { await send(path, 'DELETE'); onDeleted() })

  return (
    <form ref={form} className="panel" aria-label={isNew ? 'New tool' : `Tool ${stored.id}`}
      onSubmit={(e: FormEvent) => { e.preventDefault(); save() }}>
      <div className="panel-head">
        <h3 ref={heading} tabIndex={-1}>{isNew ? 'New tool' : stored.description}</h3>
        {!isNew && <span className="label">{stored.id}{stored.active ? '' : ' · Inactive'}</span>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <fieldset>
        <Field label="Code">
          <input name="id" value={t.id} onChange={e => set({ id: e.target.value })} disabled={!isNew}
            required maxLength={20} placeholder="T-10" autoFocus={isNew} />
        </Field>
        <Field label="What it does">
          <select name="kind" value={t.kind} onChange={e => set({ kind: e.target.value as ToolKind })}>
            {Object.entries(TOOL_KIND).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Description" wide>
          <input name="description" value={t.description} onChange={e => set({ description: e.target.value })} required placeholder="OD roughing holder" />
        </Field>
        <Field label="Insert"><input name="insert" value={t.insert} onChange={e => set({ insert: e.target.value })} placeholder="CNMG 120408" /></Field>
        {sized && (
          <Field label={sized} unit="mm">
            <NumberInput name="size_mm" min={0.01} required={false} value={t.size_mm ?? NaN}
              onChange={n => set({ size_mm: Number.isNaN(n) ? null : n })} />
          </Field>
        )}
        <Field label="In stock" unit="pcs">
          <NumberInput name="quantity" step="1" min={0} value={t.quantity} onChange={n => set({ quantity: n })} />
        </Field>
        <Field label="Location"><input name="location" value={t.location} onChange={e => set({ location: e.target.value })} placeholder="Rack A1" /></Field>
      </fieldset>
      <fieldset>
        <legend className="label">Used on</legend>
        <CheckSet options={Object.keys(TYPE_NAME) as MachineType[]} labels={TYPE_NAME}
          value={t.used_on} onChange={used_on => set({ used_on })} />
      </fieldset>
      <FormActions isNew={isNew} toggle={stored.active ? 'Mark inactive' : 'Mark active'} instead="mark it inactive"
        busy={busy} what={stored.id} onCancel={onCancel} onToggle={toggleActive} onDelete={remove} />
    </form>
  )
}
