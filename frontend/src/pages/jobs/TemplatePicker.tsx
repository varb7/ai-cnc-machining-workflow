import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, api, send } from '../../api'
import type { Estimate, Template, TemplateKind } from '../../types'
import { Field, NumberInput } from '../shop/fields'

// three.js only loads once a template is picked
const Sketch3D = lazy(() => import('../../components/Sketch3D'))

const n = (x: number) => x.toLocaleString('en', { maximumFractionDigits: 1 })

/** Start a new job from a simple-part template: sizes in, a 3D sketch, and the route and times sent to the form. */
export function TemplatePicker({ material, onEstimate, onClear }: {
  material: string
  onEstimate: (e: Estimate, dims: Record<string, number>, name: string) => void
  onClear: () => void
}) {
  const [templates, setTemplates] = useState<Template[]>([])
  const [kind, setKind] = useState<TemplateKind | ''>('')
  const [dims, setDims] = useState<Record<string, number>>({})
  // the last answer, kept with the inputs it answered so a stale one is never shown
  const [answer, setAnswer] = useState<{ key: string; est?: Estimate; error?: ApiError } | null>(null)
  // the sizes the operations below were last filled from
  const [applied, setApplied] = useState<string | null>(null)
  const select = useRef<HTMLSelectElement>(null)

  useEffect(() => { api<Template[]>('/templates').then(setTemplates, () => setTemplates([])) }, [])
  const tpl = templates.find(t => t.kind === kind)
  const filled = Object.fromEntries(Object.entries(dims).filter(([, v]) => Number.isFinite(v)))
  const ready = !!tpl && tpl.dims.every(d => !d.required || Number.isFinite(dims[d.key]))

  // asks for the estimate a moment after the last key; each answer fills the form's route and times
  const key = JSON.stringify([kind, filled, material])
  useEffect(() => {
    if (!tpl || !ready) return
    let live = true // an answer for sizes since changed, or for a template since dropped, must not fill the form
    const t = setTimeout(() => {
      send<Estimate>(`/templates/${tpl.kind}/estimate`, 'POST', { dims: filled, material }).then(
        e => { if (!live) return; setAnswer({ key, est: e }); setApplied(`Ø${n(e.dia_mm)} × ${n(e.length_mm)} mm`); onEstimate(e, filled, tpl.name) },
        (e: ApiError) => { if (live) setAnswer({ key, error: e }) },
      )
    }, 300)
    return () => { live = false; clearTimeout(t) }
    // key holds every input the request uses; onEstimate is a fresh function each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready])
  const current = ready && answer?.key === key ? answer : null
  const est = current?.est ?? null
  const error = current?.error ?? null

  // while a size is wrong the job can't be added: the operations below would be for other sizes
  useEffect(() => {
    select.current?.setCustomValidity(error ? "Fix the shape's sizes, or pick None, before adding the job." : '')
  }, [error])

  const profile = useMemo(
    () => est && { segments: est.segments, holes: est.holes, holeDepth: est.segments[0][1] },
    [est],
  )
  const pick = (k: TemplateKind | '') => {
    setKind(k); setDims({}); setAnswer(null); setApplied(null)
    if (!k) onClear()
  }

  return (
    <fieldset className="tpl">
      <Field label="Start from a template" wide>
        <select ref={select} name="template" value={kind} onChange={e => pick(e.target.value as TemplateKind | '')}>
          <option value="">None: enter the route by hand</option>
          {templates.map(t => <option key={t.kind} value={t.kind}>{t.name}</option>)}
        </select>
      </Field>
      {tpl && (
        <>
          {tpl.dims.map(d => (
            <Field key={d.key} label={d.label} unit={d.key === 'n' ? undefined : 'mm'}>
              <NumberInput name={`dims.${d.key}`} aria-invalid={error?.field === `dims.${d.key}` || undefined} value={dims[d.key] ?? NaN} required={d.required} min={0}
                placeholder={d.required ? undefined : 'if any'}
                step={d.key === 'n' ? '1' : 'any'} onChange={v => setDims(prev => ({ ...prev, [d.key]: v }))} />
            </Field>
          ))}
          {error && (
            <p className="form-error wide" role="alert">
              {error.message}.{applied && ` The operations below are still for ${applied}.`}
            </p>
          )}
          <div className={`sketch wide${profile && est ? '' : ' empty'}`}>
            {profile && est ? (
              <Suspense fallback={<p className="sketch-wait">Drawing…</p>}>
                <Sketch3D profile={profile} label={`3D sketch of the ${tpl.name.toLowerCase()}, Ø${n(est.dia_mm)} × ${n(est.length_mm)} mm`} />
              </Suspense>
            ) : (
              <p className="sketch-wait"><span>{error ? 'Fix the size above to see it.' : ready ? 'Drawing…' : `Enter the ${tpl.name.toLowerCase()}'s sizes to see it.`}</span></p>
            )}
          </div>
          {est && (
            <>
              <p className="sketch-cap wide">
                <span>Ø{n(est.dia_mm)} × {n(est.length_mm)} <small>mm</small></span>
                <span>from Ø{n(est.stock_dia_mm)} × {n(est.stock_length_mm)} <small>mm</small> {est.material_label}</span>
                <span>{n(est.removed_cm3)} <small>cm³</small> cut away</span>
              </p>
              <p className="hint wide drag">Drag the sketch to turn it.</p>
              <p className="hint wide">
                {est.note} Changing a size or the material fills the operations below again.
              </p>
            </>
          )}
        </>
      )}
    </fieldset>
  )
}
