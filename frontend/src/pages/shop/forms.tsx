import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { send, type ApiError } from '../../api'
import { TYPE_NAME, type Machine, type MachineType, type Operator } from '../../types'
import { OPTION_NAME } from './data'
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

/** Runs a save or delete, keeping the busy flag and error; marks and focuses the field the backend rejected. */
function useSubmit(form: RefObject<HTMLFormElement | null>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('')
    form.current?.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'))
    try { await work() } catch (e) {
      setError((e as Error).message)
      const field = (e as ApiError).field
      const input = field && form.current?.querySelector<HTMLElement>(`[name="${CSS.escape(field)}"]`)
      if (input) { input.setAttribute('aria-invalid', 'true'); input.focus() }
    } finally { setBusy(false) }
  }
  return { busy, error, run }
}

/** On open: bring the whole panel into view (under the table below 1100px, beside it above) and focus its heading. */
function usePanelFocus(isNew: boolean) {
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'start' }) // lands below the top bar via the panel's scroll-margin-top
    if (!isNew) heading.current?.focus({ preventScroll: true }) // a new record focuses its first field instead
  }, [isNew])
  return { form, heading }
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

      <FormActions isNew={isNew} active={stored.active} busy={busy} what={m.id} onCancel={onCancel}
        onToggleActive={toggleActive} onDelete={remove} />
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
      <FormActions isNew={isNew} active={stored.active} busy={busy} what={stored.name} onCancel={onCancel}
        onToggleActive={toggleActive} onDelete={remove} />
    </form>
  )
}
