import { useEffect, useRef, useState } from 'react'
import { send } from '../../api'
import { mayLeave } from '../../panel'
import type { BackplotResult, Machine, PartFile } from '../../types'
import { KEPT, KEPT_MACHINE } from '../backplot/BackplotPage'
import { fmtDur, keep } from '../backplot/format'
import { Workspace } from '../backplot/Workspace'
import type { Op } from './data'

const minutes = (r: BackplotResult) => Math.max(0.01, Math.round((r.total_s / 60) * 100) / 100)
const fmtMin = (x: number) => x.toLocaleString('en', { maximumFractionDigits: 2 })

/** The program and its backplot, read only, in a dialog over the job panel. */
function Viewer({ file, machine, result, onClose }: {
  file: PartFile; machine: Machine; result: BackplotResult; onClose: () => void
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  const [program, setProgram] = useState<string | null>(null)
  const [failed, setFailed] = useState('')
  useEffect(() => { dlg.current?.showModal() }, [])
  useEffect(() => {
    fetch(`/api/files/${file.id}/content`).then(r => {
      if (!r.ok) throw new Error(`${file.name} could not be read from the file store (${r.status})`)
      return r.text()
    }).then(setProgram, (e: Error) => setFailed(e.message))
  }, [file.id, file.name])
  return (
    <dialog ref={dlg} className="viewer bp-viewer" aria-labelledby="bpv-h" onClose={onClose}>
      <div className="viewer-head">
        <h3 id="bpv-h">{file.name}</h3>
        <span className="label">{file.part} · {file.revision ? `rev ${file.revision}` : 'no revision'} · on {machine.id}</span>
        {/* only once it is read: an empty one would replace the program kept on the Backplot tab */}
        {program !== null && (
          <a className="btn" href="#backplot" onClick={e => {
            if (!mayLeave()) return e.preventDefault()
            keep(KEPT, program); keep(KEPT_MACHINE, machine.id)
          }}>Open in Backplot</a>
        )}
        <button className="btn primary" type="button" onClick={() => dlg.current?.close()} autoFocus>Close</button>
      </div>
      <div className="backplot">
        <Workspace program={program ?? ''} result={result} state={failed ? { error: failed } : program === null ? 'drawing' : 'ready'}
          machine={machine} fitKey={file.id} empty="Reading the program…" />
      </div>
    </dialog>
  )
}

/**
 * Which program an operation runs, and what its backplot says: the time for one run, the warnings, and
 * "Use" to put that time into the cycle per part. Nothing changes until Use is pressed and the job saved.
 */
export function OpProgram({ op, machine, programs, revision, onChange }: {
  op: Op; machine?: Machine; programs: PartFile[]; revision: string
  onChange: (patch: Partial<Op>) => void
}) {
  const id = op.program_file_id ?? null
  const file = programs.find(f => f.id === id)
  const key = id && machine?.type === 'lathe' ? `${id}|${machine.id}` : ''
  const [got, setGot] = useState<{ key: string; r?: BackplotResult; error?: string } | null>(null)
  const [viewing, setViewing] = useState(false)

  useEffect(() => {
    if (!key || !machine) return
    let live = true
    send<BackplotResult>('/backplot', 'POST', { machine_id: machine.id, file_id: id }).then(
      r => live && setGot({ key, r }),
      (e: Error) => live && setGot({ key, error: e.message }),
    )
    return () => { live = false }
  }, [key, id, machine])

  const now = got?.key === key ? got : null
  const r = now?.r
  const warnings = r ? r.problems.filter(p => p.level !== 'note').length : 0
  const sameRev = (f: PartFile) => f.revision.trim().toUpperCase() === revision.trim().toUpperCase()

  return (
    <div className="op-prog field wide">
      <span className="label">Program</span>
      <div className="op-prog-row">
        <span className="ctl">
          <select aria-label="Program" value={id ?? ''}
            onChange={e => onChange({ program_file_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">None</option>
            {id && !file && <option value={id}>A file no longer on this part</option>}
            {programs.map(f => (
              <option key={f.id} value={f.id}>{f.name}{sameRev(f) ? '' : ` (${f.revision ? `rev ${f.revision}` : 'no revision'})`}</option>
            ))}
          </select>
        </span>
        {id && (!machine
          ? <span className="mute">Choose the machine to backplot it.</span>
          : machine.type !== 'lathe'
            ? <span className="mute">The backplot reads lathe programs for now; {machine.id} is a {machine.type.toUpperCase()}.</span>
            : now?.error
              ? <span className="op-prog-err" role="alert"><span className="label late">Not backplotted</span> {now.error}</span>
              : !r
                ? <span className="mute" role="status">Backplotting on {machine.id}…</span>
                : <span className="op-prog-res" role="status">
                  <span>
                    Backplot {!r.complete && 'at least '}<strong>{fmtDur(r.total_s)}</strong> a run
                    {!r.complete && <span className="label late"> Incomplete</span>}
                    {r.complete && warnings > 0 && <span className="label warn"> {warnings} {warnings === 1 ? 'warning' : 'warnings'}</span>}
                  </span>
                  <span className="ph">
                    {file && <button className="btn quiet" type="button" onClick={() => setViewing(true)}>View</button>}
                    {r.complete && (Math.abs(op.cycle_min - minutes(r)) < 0.005
                      ? <span className="label">In use</span>
                      : <button className="btn" type="button" onClick={() => onChange({ cycle_min: minutes(r) })}>
                        Use {fmtMin(minutes(r))} min
                      </button>)}
                  </span>
                </span>)}
      </div>
      {!programs.length && !id && (
        <p className="hint">No program on this part yet. Add one (.nc, .tap, or a bare O1234) under Drawings and models below.</p>
      )}
      {r && !r.complete && <p className="hint">The program has errors, so its time is not offered for the plan. View it to see which lines.</p>}
      {viewing && file && machine && r && <Viewer file={file} machine={machine} result={r} onClose={() => setViewing(false)} />}
    </div>
  )
}
