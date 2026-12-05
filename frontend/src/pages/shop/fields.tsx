import { useState, type ReactNode } from 'react'

export function Field({ label, unit, wide, children }: {
  label: string; unit?: string; wide?: boolean; children: ReactNode
}) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span className="label">{label}</span>
      <span className="ctl">{children}{unit && <span className="unit">{unit}</span>}</span>
    </label>
  )
}

/** Number input that keeps an empty box empty (NaN) instead of turning it into 0. Required unless told otherwise. */
export function NumberInput({ value, onChange, step = 'any', required = true, ...rest }: {
  value: number; onChange: (n: number) => void; step?: string; min?: number; max?: number; required?: boolean; name?: string; autoFocus?: boolean; placeholder?: string
}) {
  return (
    <input
      type="number" inputMode="decimal" step={step} required={required} {...rest}
      value={Number.isNaN(value) ? '' : value}
      onChange={e => onChange(e.target.valueAsNumber)}
    />
  )
}

/** A set of checkboxes over a list of strings, keeping any value it has no box for. */
export function CheckSet<T extends string>({ options, labels, value, onChange }: {
  options: T[]; labels: Record<string, string>; value: T[]; onChange: (v: T[]) => void
}) {
  return (
    <span className="checks">
      {options.map(o => (
        <label key={o} className="check">
          <input
            type="checkbox" checked={value.includes(o)}
            onChange={e => onChange(e.target.checked ? [...value, o] : value.filter(v => v !== o))}
          />
          {labels[o] ?? o}
        </label>
      ))}
    </span>
  )
}

/** Save, cancel, a status switch (e.g. "Mark inactive", "Close job") and a two-step delete, shared by the record forms. */
export function FormActions({ isNew, toggle, instead, busy, what, onCancel, onToggle, onDelete }: {
  isNew: boolean; toggle: string; instead: string; busy: boolean; what: string
  onCancel: () => void; onToggle: () => void; onDelete: () => void
}) {
  return (
    <div className="actions">
      <button className="btn primary" type="submit" disabled={busy}>
        {busy ? 'Saving…' : isNew ? 'Add' : 'Save changes'}
      </button>
      <button className="btn" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
      {!isNew && (
        <>
          <button className="btn" type="button" onClick={onToggle} disabled={busy}>{toggle}</button>
          <ConfirmDelete what={what} instead={instead} busy={busy} onDelete={onDelete} />
        </>
      )}
    </div>
  )
}

export function ConfirmDelete({ what, instead, busy, onDelete }: { what: string; instead: string; busy: boolean; onDelete: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return <button className="btn quiet" type="button" onClick={() => setAsking(true)} disabled={busy}>Delete…</button>
  }
  return (
    <p className="confirm" role="alert">
      Delete {what} for good? Only for a record entered by mistake; otherwise {instead}.
      <span>
        <button className="btn primary" type="button" onClick={onDelete} disabled={busy}>Delete</button>
        <button className="btn" type="button" onClick={() => setAsking(false)} autoFocus>Keep it</button>
      </span>
    </p>
  )
}
