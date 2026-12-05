import { useState, type FormEvent } from 'react'
import { api, send } from '../../api'
import { usePanelFocus, useSubmit } from '../../panel'
import { TYPE_NAME, type MachineType, type Template, type TemplateOp } from '../../types'
import { opNo } from '../jobs/data'
import { Field, NumberInput } from './fields'

const BLANK: TemplateOp = { name: '', machine_type: 'lathe', setup_min: NaN, turn_pct: 0, drill_pct: 0 }
const total = (route: TemplateOp[], k: 'turn_pct' | 'drill_pct') => route.reduce((s, o) => s + (o[k] || 0), 0)

/** The usual route of a part template: what each operation does, on which kind of machine, and its share of the work. */
export function TemplateForm({ record, onSaved, onCancel }: {
  record: Template; onSaved: (t: Template) => void; onCancel: () => void
}) {
  const [route, setRoute] = useState(record.route)
  const { form, heading } = usePanelFocus(false)
  const { busy, error, run } = useSubmit(form)
  const path = `/templates/${record.kind}`
  const setOp = (i: number, patch: Partial<TemplateOp>) => setRoute(route.map((o, k) => (k === i ? { ...o, ...patch } : o)))

  const save = () => run(async () => onSaved(await send<Template>(path, 'PUT', { route })))
  const reset = () => run(async () => {
    await send(path, 'DELETE')
    const fresh = (await api<Template[]>('/templates')).find(t => t.kind === record.kind)
    if (fresh) { setRoute(fresh.route); onSaved(fresh) }
  })
  const turn = total(route, 'turn_pct'), drill = total(route, 'drill_pct')

  return (
    <form ref={form} className="panel" aria-label={`${record.name} template`}
      onSubmit={(e: FormEvent) => { e.preventDefault(); save() }}>
      <div className="panel-head">
        <h3 ref={heading} tabIndex={-1}>{record.name}</h3>
        <span className="label">{record.changed ? "The shop's own route" : 'Built-in route'}</span>
      </div>
      <p className="hint">
        A new job from this template gets these operations. Each one takes its share of the part's turning and drilling
        time, worked out from the sizes and the material; machines are picked by size.
      </p>
      {error && <p className="form-error" role="alert">{error}</p>}

      <fieldset className="ops">
        <legend className="label">Usual route</legend>
        {route.map((o, i) => (
          <div key={i} className="opstep">
            <div className="op-head">
              <strong>{opNo(i)}</strong>
              <span className="op-moves">
                <button className="btn quiet" type="button" onClick={() => setRoute(route.filter((_, k) => k !== i))}
                  disabled={route.length === 1} aria-label={`Remove ${opNo(i)}`}>Remove</button>
              </span>
            </div>
            <Field label="What is done" wide>
              <input name={`route.${i}.name`} value={o.name} onChange={e => setOp(i, { name: e.target.value })} required />
            </Field>
            <Field label="Machine type">
              <select name={`route.${i}.machine_type`} value={o.machine_type}
                onChange={e => setOp(i, { machine_type: e.target.value as MachineType })}>
                {Object.entries(TYPE_NAME).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Setup" unit="min">
              <NumberInput name={`route.${i}.setup_min`} min={0} value={o.setup_min} onChange={n => setOp(i, { setup_min: n })} />
            </Field>
            <Field label="Share of turning" unit="%">
              <NumberInput name={`route.${i}.turn_pct`} min={0} max={100} value={o.turn_pct} onChange={n => setOp(i, { turn_pct: n })} />
            </Field>
            <Field label="Share of drilling" unit="%">
              <NumberInput name={`route.${i}.drill_pct`} min={0} max={100} value={o.drill_pct} onChange={n => setOp(i, { drill_pct: n })} />
            </Field>
          </div>
        ))}
        <div className="op-foot">
          <button className="btn" type="button" onClick={() => setRoute([...route, { ...BLANK }])}>Add operation</button>
          <p>
            Turning <strong>{turn}%</strong>{turn !== 100 && <span className="off"> must make 100%</span>}
            {' · '}drilling <strong>{drill}%</strong>{drill !== 100 && drill !== 0 && <span className="off"> must make 100% or 0%</span>}
          </p>
        </div>
      </fieldset>

      <div className="actions">
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button className="btn" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
        {record.changed && <button className="btn quiet" type="button" onClick={reset} disabled={busy}>Back to the built-in route</button>}
      </div>
    </form>
  )
}
