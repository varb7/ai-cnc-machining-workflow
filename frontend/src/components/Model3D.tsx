import { useEffect, useRef, useState } from 'react'
import {
  Box3, BufferAttribute, BufferGeometry, DoubleSide, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh,
  MeshLambertMaterial, Vector3,
} from 'three'
import { readCad, type CadMesh } from './readCad'
import { INK, PAPER, mountStage } from './stage3d'

const n = (x: number) => x.toLocaleString('en', { maximumFractionDigits: 1 })

function model(meshes: CadMesh[]) {
  const group = new Group()
  const paper = new MeshLambertMaterial({ color: PAPER, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  const ink = new LineBasicMaterial({ color: INK })
  for (const m of meshes) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(m.attributes.position.array), 3))
    if (m.attributes.normal) g.setAttribute('normal', new BufferAttribute(new Float32Array(m.attributes.normal.array), 3))
    else g.computeVertexNormals()
    g.setIndex(m.index.array)
    group.add(new Mesh(g, paper))
    group.add(new LineSegments(new EdgesGeometry(g, 30), ink))
  }
  group.rotation.x = -Math.PI / 2 // CAD draws Z up; the stage has Y up
  return group
}

type State =
  | { at: 'loading' | 'reading' }
  | { at: 'shown'; size: [number, number, number]; bodies: number }
  | { at: 'failed'; why: string }

/** A STEP or IGES file, read in the browser and shown on the same paper as the template sketches. */
export default function Model3D({ url, format, name }: { url: string; format: 'step' | 'iges'; name: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<State>({ at: 'loading' })
  const kind = format.toUpperCase()

  useEffect(() => {
    let stop: (() => void) | undefined
    const ctl = new AbortController()
    ;(async () => {
      const res = await fetch(url, { signal: ctl.signal })
      if (!res.ok) {
        // the store says why, e.g. "listed but missing from the file store"
        const detail = await res.json().then(b => b?.detail, () => null)
        throw new Error(typeof detail === 'string' ? detail : `the file store answered ${res.status}`)
      }
      const bytes = await res.arrayBuffer()
      setState({ at: 'reading' })
      const cad = await readCad(format, bytes, ctl.signal)
      if (ctl.signal.aborted) return
      if (!cad.success || cad.meshes.length === 0) throw new Error('no solid or surface was found in it')
      const group = model(cad.meshes)
      const s = new Box3().setFromObject(group).getSize(new Vector3())
      if (box.current) stop = mountStage(box.current, group, 1.05).stop
      setState({ at: 'shown', size: [s.x, s.z, s.y], bodies: cad.meshes.length })
    })().catch((e: Error) => { if (!ctl.signal.aborted) setState({ at: 'failed', why: e.message.replace(/\.$/, '') }) })
    return () => { ctl.abort(); stop?.() }
  }, [url, format])

  const shown = state.at === 'shown'
  return (
    <figure className="model">
      {/* the img role only once there is a picture: inside it, the status lines would not be read out */}
      <div ref={box} className={`model3d${shown ? '' : state.at === 'failed' ? ' failed' : ' empty'}`}
        {...(shown ? { role: 'img', 'aria-label': `3D view of ${name}` } : {})}>
        {(state.at === 'loading' || state.at === 'reading') && (
          <p className="sketch-wait" role="status">
            <span>{state.at === 'loading' ? `Fetching ${name}…` : `Reading the ${kind} file…`}</span>
          </p>
        )}
        {state.at === 'failed' && (
          <p className="form-error model-error" role="alert">
            <strong>Could not read</strong> {name}: {state.why}. Download it to open it in your CAD program.
          </p>
        )}
      </div>
      {shown && (
        <figcaption className="sketch-cap">
          <span>{state.size.map(n).join(' × ')} <small>mm</small> overall</span>
          <span>{state.bodies} {state.bodies === 1 ? 'body' : 'bodies'}</span>
          <span className="drag">Drag to turn it; scroll or pinch to zoom.</span>
        </figcaption>
      )}
    </figure>
  )
}
