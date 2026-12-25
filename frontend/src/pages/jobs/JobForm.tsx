import { useEffect, useState, type FormEvent } from 'react'
import { api, send } from '../../api'
import { TYPE_NAME, type Estimate, type Job, type Machine, type MachineType, type OpActual, type Operation, type PartFile } from '../../types'
import { Field, FormActions, NumberInput } from '../shop/fields'
import { usePanelFocus, useSubmit, useUnsaved } from '../../panel'
import { OP_STATUS, fmtHours, hours, newOp, opNo, type Op } from './data'
import { TemplatePicker } from './TemplatePicker'
import { Files } from '../../components/Files'
import { OpProgram } from './OpProgram'
import { Dur, Over } from '../floor/Station'

type Props = {
  record: Job; isNew: boolean; machines: Machine[]; customers: string[]
  note?: string // where a prefilled new job came from
  onSaved: (j: Job) => void; onDeleted: () => void; onCancel: () => void
}

/** What the API takes: trimmed text, operations without their client-only keys. */
const body = (r: Job, closed = r.closed) => ({
  job_no: r.job_no.trim(), customer: r.customer.trim(), part: r.part.trim(), revision: r.revision.trim(),
  quantity: r.quantity, due_date: r.due_date, material: r.material.trim(), closed,
  dia_mm: r.dia_mm, length_mm: r.length_mm, template: r.template ?? null,
  operations: r.operations.map((o, i) => ({
    id: o.id, name: o.name.trim(), machine_id: o.machine_id, setup_min: o.setup_min, cycle_min: o.cycle_min, status: o.status,
    transfer_qty: i === 0 ? null : o.transfer_qty ?? null, // the first has nothing before it to overlap
    program_file_id: o.program_file_id ?? null,
  })),
})

// an empty size box is "no size", not 0
const size = (n: number) => (Number.isNaN(n) ? null : n)

/** What the operation really took so far, against the estimate in the form. */
function Actual({ o, a }: { o: Operation; a?: OpActual }) {
  if (!a || (a.setup_min === null && a.cycle_min === null && !a.good && !a.scrap)) return null
  return (
    <p className="op-actual">
      <span className="label">Really took</span>
      {a.setup_min !== null && <span>setup <strong><Dur min={a.setup_min} /></strong><Over actual={a.setup_min} est={o.setup_min} /></span>}
      {a.cycle_min !== null && <span><strong>{a.cycle_min.toLocaleString('en', { maximumFractionDigits: 2 })}</strong> <small>min</small> a part<Over actual={a.cycle_min} est={o.cycle_min} /></span>}
      <span>{a.good.toLocaleString('en')} good{a.scrap > 0 && `, ${a.scrap.toLocaleString('en')} scrap`}</span>
    </p>
  )
}

export function JobForm({ record, isNew, machines, customers, note, onSaved, onDeleted, onCancel }: Props) {
  const [j, setJ] = useState(record)
  const [stored, setStored] = useState(record) // what the backend holds; Close job sends only this
  const { form, heading } = usePanelFocus(isNew)
  const { busy, error, run } = useSubmit(form)
  // a job prefilled from a past one is unsaved from the start
  useUnsaved((isNew && !!note) || JSON.stringify(body(j)) !== JSON.stringify(body(stored)))
  const set = (patch: Partial<Job>) => setJ(prev => ({ ...prev, ...patch }))
  const ops = j.operations as Op[]
  const setOps = (operations: Op[]) => set({ operations })
  const setOp = (i: number, patch: Partial<Operation>) => setOps(ops.map((o, k) => (k === i ? { ...o, ...patch } : o)))
  const swap = (i: number, k: number) => {
    const next = [...ops]; [next[i], next[k]] = [next[k], next[i]]; setOps(next)
  }
  const path = `/jobs/${j.id}`
  // what the floor log says each operation really took; the form works without it
  const [actuals, setActuals] = useState<OpActual[]>([])
  useEffect(() => {
    if (isNew) return
    let on = true
    api<OpActual[]>(`/jobs/${record.id}/actuals`).then(a => { if (on) setActuals(a) }, () => {})
    return () => { on = false }
  }, [isNew, record.id])
  // the part's program files, from the list the Drawings and models section loads; this revision's first
  const [partFiles, setPartFiles] = useState<PartFile[]>([])
  const sameRev = (f: PartFile) => f.revision.trim().toUpperCase() === j.revision.trim().toUpperCase()
  const programs = partFiles.filter(f => f.kind === 'program').sort((a, b) => Number(sameRev(b)) - Number(sameRev(a)))

  // a template's estimate fills the size, the route and its times, and is kept with the job to tune the rules later
  const fromTemplate = (e: Estimate, dims: Record<string, number>, name: string) => setJ(prev => ({
    ...prev, part: prev.part || name, dia_mm: e.dia_mm, length_mm: e.length_mm,
    template: { kind: e.kind, dims, rule: e.operations.map(o => ({ setup_min: o.rule_setup_min, cycle_min: o.rule_cycle_min })) },
    operations: e.operations.map(o => ({
      ...newOp(), name: o.name, machine_id: o.machine_id, setup_min: o.setup_min, cycle_min: o.cycle_min, why: o.machine_note,
    })),
  }))

  const save = () => run(async () => {
    const saved = await send<Job>(isNew ? '/jobs' : path, isNew ? 'POST' : 'PUT', body(j))
    setJ(saved); setStored(saved); onSaved(saved)
  })
  const toggleClosed = () => run(async () => {
    const saved = await send<Job>(path, 'PUT', body(stored, !stored.closed))
    setStored(saved); set({ closed: saved.closed }); onSaved(saved) // unsaved edits in the form stay unsaved
  })
  const remove = () => run(async () => { await send(path, 'DELETE'); onDeleted() })

  // active machines by type, plus any inactive one an operation already uses
  const usable = machines.filter(m => m.active || ops.some(o => o.machine_id === m.id))
  const total = ops.reduce((s, o) => s + hours(o, j.quantity), 0)
  const setup = ops.reduce((s, o) => s + o.setup_min / 60, 0)

  return (
    <form ref={form} className="panel" aria-label={isNew ? 'New job' : `Job ${stored.job_no}`}
      onSubmit={(e: FormEvent) => { e.preventDefault(); save() }}>
      <div className="panel-head">
        <h3 ref={heading} tabIndex={-1}>{isNew ? 'New job' : stored.job_no}</h3>
        {!isNew && <span className="label">{stored.customer}{stored.closed ? ' · Closed' : ''}</span>}
      </div>
      {note && <p className="hint">{note}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      <fieldset>
        <Field label="Job no.">
          <input name="job_no" value={j.job_no} onChange={e => set({ job_no: e.target.value })} required maxLength={30}
            placeholder="J-2407" autoFocus={isNew} />
        </Field>
        <Field label="Customer">
          <input name="customer" value={j.customer} onChange={e => set({ customer: e.target.value })} required list="customers" />
          <datalist id="customers">{customers.map(c => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Part"><input name="part" value={j.part} onChange={e => set({ part: e.target.value })} required /></Field>
        <Field label="Revision"><input name="revision" value={j.revision} onChange={e => set({ revision: e.target.value })} /></Field>
        <Field label="Quantity" unit="pcs">
          <NumberInput name="quantity" step="1" min={1} value={j.quantity} onChange={n => set({ quantity: n })} />
        </Field>
        <Field label="Due date">
          <input name="due_date" type="date" value={j.due_date} onChange={e => set({ due_date: e.target.value })} required />
        </Field>
        <Field label="Material" wide>
          <input name="material" value={j.material} onChange={e => set({ material: e.target.value })} placeholder="EN8 bar 40" />
        </Field>
        <Field label="Diameter or width" unit="mm">
          <NumberInput name="dia_mm" min={0.1} required={false} value={j.dia_mm ?? NaN} onChange={n => set({ dia_mm: size(n) })} />
        </Field>
        <Field label="Length" unit="mm">
          <NumberInput name="length_mm" min={0.1} required={false} value={j.length_mm ?? NaN} onChange={n => set({ length_mm: size(n) })} />
        </Field>
      </fieldset>

      {isNew && <TemplatePicker material={j.material} onEstimate={fromTemplate} onClear={() => set({ template: null })} />}

      <fieldset className="ops">
        <legend className="label">Operations, in the order they run</legend>
        {ops.map((o, i) => (
          <div key={o.id ?? o.tmp} className="opstep">
            <div className="op-head">
              <strong>{opNo(i)}</strong>
              {Number.isFinite(hours(o, j.quantity)) && <span className="label">{fmtHours(hours(o, j.quantity))} <span className="si">h</span></span>}
              <span className="op-moves">
                <button className="btn quiet" type="button" onClick={() => swap(i, i - 1)} disabled={i === 0}
                  aria-label={`Move ${opNo(i)} earlier`}>Earlier</button>
                <button className="btn quiet" type="button" onClick={() => swap(i, i + 1)} disabled={i === ops.length - 1}
                  aria-label={`Move ${opNo(i)} later`}>Later</button>
                <button className="btn quiet" type="button" onClick={() => setOps(ops.filter((_, k) => k !== i))}
                  disabled={ops.length === 1} aria-label={`Remove ${opNo(i)}`}>Remove</button>
              </span>
            </div>
            <Field label="What is done" wide>
              <input name={`operations.${i}.name`} value={o.name} onChange={e => setOp(i, { name: e.target.value })}
                placeholder="Turn OD, face, part off" />
            </Field>
            <Field label="Machine">
              <select name={`operations.${i}.machine_id`} value={o.machine_id} required
                onChange={e => setOp(i, { machine_id: e.target.value })}>
                <option value="" disabled>Choose</option>
                {(Object.keys(TYPE_NAME) as MachineType[]).map(t => {
                  const list = usable.filter(m => m.type === t)
                  return list.length > 0 && (
                    <optgroup key={t} label={TYPE_NAME[t]}>
                      {list.map(m => <option key={m.id} value={m.id}>{m.id} · {m.name}{m.active ? '' : ' (inactive)'}</option>)}
                    </optgroup>
                  )
                })}
              </select>
            </Field>
            <Field label="Status">
              <select name={`operations.${i}.status`} value={o.status} onChange={e => setOp(i, { status: e.target.value as Op['status'] })}>
                {Object.entries(OP_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Setup" unit="min">
              <NumberInput name={`operations.${i}.setup_min`} min={0} value={o.setup_min} onChange={n => setOp(i, { setup_min: n })} />
            </Field>
            <Field label="Cycle per part" unit="min">
              <NumberInput name={`operations.${i}.cycle_min`} min={0.01} value={o.cycle_min} onChange={n => setOp(i, { cycle_min: n })} />
            </Field>
            <Actual o={o} a={actuals.find(a => a.operation_id === o.id)} />
            {i > 0 && (
              <Field label={`Parts needed from ${opNo(i - 1)} to start`} unit="pcs" wide>
                <NumberInput name={`operations.${i}.transfer_qty`} step="1" min={1} required={false} placeholder="All parts, the whole batch"
                  value={o.transfer_qty ?? NaN} onChange={n => setOp(i, { transfer_qty: size(n) })} />
              </Field>
            )}
            {i > 0 && !!o.transfer_qty && (
              <p className="hint wide">Overlaps {opNo(i - 1)}: parts come over {o.transfer_qty.toLocaleString('en')} at a time. The plan starts it as early as it can without waiting for parts halfway.</p>
            )}
            {o.why && <p className={`hint wide${o.machine_id ? '' : ' late'}`}>{o.why}</p>}
            <OpProgram op={o} machine={machines.find(m => m.id === o.machine_id)} programs={programs}
              revision={j.revision} onChange={patch => setOp(i, patch)} />
          </div>
        ))}
        <div className="op-foot">
          <button className="btn" type="button" onClick={() => setOps([...ops, newOp()])}>Add operation</button>
          <p>Machine time <strong>{fmtHours(total)}{Number.isFinite(total) && ' h'}</strong>{setup > 0 && <> · setup {fmtHours(setup)} h</>}</p>
        </div>
      </fieldset>

      <section className="files-set" aria-label="Drawings and models">
        <Files part={j.part} revision={j.revision} onFiles={setPartFiles} />
      </section>

      <FormActions isNew={isNew} toggle={stored.closed ? 'Reopen job' : 'Close job'} instead="close it once it has shipped"
        busy={busy} what={stored.job_no} onCancel={onCancel} onToggle={toggleClosed} onDelete={remove} />
    </form>
  )
}
