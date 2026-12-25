import { Suspense, lazy, useEffect, useRef, useState, type DragEvent } from 'react'
import { api } from '../api'
import type { PartFile } from '../types'

// three.js and the STEP reader only load once a 3D file is opened
const Model3D = lazy(() => import('./Model3D'))

const MAX_BYTES = 50 * 1024 * 1024
const KIND_TAG = { step: 'STEP', iges: 'IGES', pdf: 'PDF', program: 'NC', other: 'FILE' } as const

const fileUrl = (f: PartFile, download = false) => `/api/files/${f.id}/content${download ? '?download=true' : ''}`
const is3d = (f: PartFile): f is PartFile & { kind: 'step' | 'iges' } => f.kind === 'step' || f.kind === 'iges'

function fmtSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`
  return `${(bytes / 1024 / 1024).toLocaleString('en', { maximumFractionDigits: 1 })} MB`
}
const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const rev = (r: string) => (r ? `rev ${r}` : 'no revision')
// as the store keys them (files.part_key, files.rev_key): case and spacing ignored
const words = (x: string) => x.split(/\s+/).filter(Boolean).join(' ')
const same = (a: string, b: string) => words(a).toUpperCase() === words(b).toUpperCase()

/** The 3D view of a STEP or IGES file, in a dialog over the page. */
function Viewer({ file, onClose }: { file: PartFile & { kind: 'step' | 'iges' }; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null)
  useEffect(() => { dlg.current?.showModal() }, [])
  return (
    <dialog ref={dlg} className="viewer" aria-labelledby="viewer-h" onClose={onClose}>
      <div className="viewer-head">
        <h3 id="viewer-h">{file.name}</h3>
        <span className="label">{file.part} · {rev(file.revision)}</span>
        <span className="file-meta">{fmtSize(file.size)}</span>
        <a className="btn" href={fileUrl(file, true)}>Download</a>
        <button className="btn primary" type="button" onClick={() => dlg.current?.close()} autoFocus>Close</button>
      </div>
      <Suspense fallback={<div className="model3d empty"><p className="sketch-wait"><span>Loading the 3D viewer…</span></p></div>}>
        <Model3D url={fileUrl(file)} format={file.kind} name={file.name} />
      </Suspense>
    </dialog>
  )
}

function Remove({ file, onRemoved }: { file: PartFile; onRemoved: (error?: string) => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return <button className="btn quiet" type="button" onClick={() => setAsking(true)} aria-label={`Remove ${file.name}`}>Remove</button>
  }
  return (
    <span className="file-confirm" role="alert">
      <span>
        Delete {file.name} from {file.part} for every job? A backup copy exists only if it was added before
        the last daily backup.
      </span>
      <span className="ph"><button className="btn quiet" type="button"
        onClick={() => api(`/files/${file.id}`, { method: 'DELETE' }).then(() => onRemoved(), (e: Error) => onRemoved(e.message))}>
        Delete
      </button>
      <button className="btn quiet" type="button" onClick={() => setAsking(false)} autoFocus>Keep</button></span>
    </span>
  )
}

/**
 * The files of a part: this revision's first, then other revisions'. Given `files`, it only shows
 * them (Parts tab); without, it loads them for part and revision and takes new ones (job panel).
 */
export function Files({ part, revision, files: given, onFiles }: {
  part: string; revision: string; files?: PartFile[]
  onFiles?: (files: PartFile[]) => void // told each list it loads (the job panel's programs come from it)
}) {
  const editable = given === undefined
  const [loaded, setLoaded] = useState<{ pk: string; files: PartFile[] } | null>(null)
  const [loadError, setLoadError] = useState('')
  const [sending, setSending] = useState<string[]>([])
  const [added, setAdded] = useState<string[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [open, setOpen] = useState<PartFile | null>(null)
  const [over, setOver] = useState(false)
  const [reload, setReload] = useState(0)
  const picker = useRef<HTMLInputElement>(null)
  const lastPk = useRef('')
  const name = part.trim()
  const pk = words(name).toLowerCase()

  useEffect(() => {
    if (!editable || !pk) return
    // a new part name waits for typing to pause; a reload after an add or a delete goes at once
    const again = lastPk.current === pk
    lastPk.current = pk
    let live = true // the answer for a part name since changed is dropped
    const t = setTimeout(() => {
      api<PartFile[]>(`/files?${new URLSearchParams({ part: name })}`).then(
        files => { if (!live) return; setLoaded({ pk, files }); setLoadError(''); onFiles?.(files) },
        (e: Error) => { if (live) setLoadError(e.message) },
      )
    }, again ? 0 : 300)
    return () => { live = false; clearTimeout(t) }
  }, [editable, name, pk, reload, onFiles])

  // a new part name starts clean (set during render, React's way to reset state on a prop change)
  const [seenPk, setSeenPk] = useState(pk)
  if (seenPk !== pk) { setSeenPk(pk); setProblems([]); setAdded([]) }

  // a file dropped beside the drop area would open in the tab and lose the job's unsaved edits
  useEffect(() => {
    if (!editable) return
    const guard = (e: globalThis.DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', guard)
    window.addEventListener('drop', guard)
    return () => { window.removeEventListener('dragover', guard); window.removeEventListener('drop', guard) }
  }, [editable])

  // until the first list for this part arrives; after that a reload keeps the last list on screen
  const ready = !editable || loaded?.pk === pk
  const files = given ?? (pk && ready ? loaded!.files : [])
  // the Parts tab shows every revision in one list; the job panel puts its own revision first
  const mine = editable ? files.filter(f => same(f.revision, revision)) : files
  const others = editable ? files.filter(f => !same(f.revision, revision)) : []

  const add = async (list: FileList | File[]) => {
    const all = [...list]
    const fits = all.filter(f => f.size <= MAX_BYTES && f.size > 0)
    const errs = all.filter(f => !fits.includes(f))
      .map(f => (f.size ? `${f.name} is over 50 MB, the most one file can be.` : `${f.name} is empty.`))
    setProblems(errs)
    setAdded([])
    setSending(fits.map(f => f.name))
    const done: string[] = []
    for (const f of fits) {
      const q = new URLSearchParams({ part: name, revision: revision.trim(), name: f.name })
      try {
        await api<PartFile>(`/files?${q}`, { method: 'POST', body: f, headers: { 'Content-Type': 'application/octet-stream' } })
        done.push(f.name)
      } catch (e) {
        errs.push(`${f.name} was not added: ${(e as Error).message}`)
        setProblems([...errs])
      }
      setSending(s => s.filter(x => x !== f.name))
    }
    setAdded(done)
    setReload(r => r + 1)
  }
  const drop = (e: DragEvent) => {
    e.preventDefault(); setOver(false)
    if (editable && name && e.dataTransfer.files.length) add(e.dataTransfer.files)
  }

  // the revision is named on a row only where it is not the one the list is about
  const row = (f: PartFile, showRev: boolean) => (
    <li key={f.id}>
      <span className="chip">{KIND_TAG[f.kind]}</span>
      {is3d(f)
        ? <button className="file-name" type="button" onClick={() => setOpen(f)}>{f.name}</button>
        : <a className="file-name" href={fileUrl(f, f.kind !== 'pdf')} target={f.kind === 'pdf' ? '_blank' : undefined} rel="noreferrer">{f.name}</a>}
      <span className="file-meta">
        {showRev && <span className="file-rev">{rev(f.revision)}</span>}
        <span>{fmtSize(f.size)}</span>
        <span>{fmtDay(f.uploaded_at)}</span>
      </span>
      <span className="file-acts">
        {is3d(f) && <button className="btn quiet" type="button" onClick={() => setOpen(f)}>View 3D</button>}
        {f.kind === 'pdf' && <a className="btn quiet" href={fileUrl(f)} target="_blank" rel="noreferrer">Open</a>}
        <a className="btn quiet" href={fileUrl(f, true)}>Download</a>
        {editable && <Remove file={f} onRemoved={err => { setProblems(err ? [err] : []); setAdded([]); setReload(r => r + 1) }} />}
      </span>
    </li>
  )

  return (
    <div className={`files${over ? ' over' : ''}`}
      onDragOver={e => { if (editable && name) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)} onDrop={drop}>
      {editable && (
        <div className="files-head">
          <h4 className="label">Drawings and models{name && <span className="ph"> · {rev(revision.trim())}</span>}</h4>
          <button className="btn" type="button" disabled={!name} onClick={() => picker.current?.click()}>Add files</button>
          <input ref={picker} type="file" multiple hidden onChange={e => { if (e.target.files) add(e.target.files); e.target.value = '' }} />
        </div>
      )}
      {editable && !name && <p className="hint">Type the part first: files belong to the part and its revision, so a repeat order finds them.</p>}
      {[...problems, ...(loadError ? [loadError] : [])].map(p => <p key={p} className="form-error" role="alert">{p}</p>)}
      {sending.length > 0 && <p className="hint" role="status">Adding {sending.join(', ')}…</p>}
      {added.length > 0 && (
        <p className="hint added" role="status">
          Added {added.join(', ')} to {name} {rev(revision.trim())}. Files are kept straight away, so Cancel does not take them off.
        </p>
      )}
      {editable && name && !ready && !loadError && <p className="hint" role="status">Looking for files of {name}…</p>}

      {ready && (mine.length > 0 || (editable && name)) && (
        <ul className="file-list">
          {mine.map(f => row(f, !editable))}
          {editable && name && mine.length === 0 && (
            <li className="file-none">No files on {rev(revision.trim())} yet. Drop drawings or STEP files here, up to 50 MB each.</li>
          )}
        </ul>
      )}
      {others.length > 0 && (
        <>
          <p className="label files-other">Other revisions of this part</p>
          <ul className="file-list">{others.map(f => row(f, true))}</ul>
        </>
      )}
      {open && is3d(open) && <Viewer file={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
