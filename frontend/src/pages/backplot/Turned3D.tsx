import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BufferGeometry, CylinderGeometry, DoubleSide, EdgesGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial,
  LineDashedMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3, type Material,
} from 'three'
import { INK, PAPER, mountStage } from '../../components/stage3d'
import type { BackplotMove } from '../../types'
import { radiusAt, turnedPart, type Turned } from './turned'

const AROUND = 128 // facets around the part
const MUTE = 0x6b6e73, LATE = 0xb42a17, SEAL_INK = 0x2c2f6b
const n = (x: number) => x.toLocaleString('en', { maximumFractionDigits: 2 })

/** The finished part: the outline spun about the centre line, threads cut as a helix. Z runs along x. */
function solid(t: Turned) {
  // rings where the outline bends, and closely along each thread so its turns show
  const rings = new Set(t.zs)
  for (const th of t.threads) for (let z = th.z0; z <= th.z1; z += Math.max(th.pitch / 24, (th.z1 - th.z0) / 1500)) rings.add(z)
  const zs = [...rings].sort((a, b) => a - b)
  const r = (z: number, a: number) => {
    const base = radiusAt(t, z)
    const th = t.threads.find(h => z >= h.z0 && z <= h.z1)
    if (!th || base <= th.minor) return base
    // a V turned along the helix: the groove's bottom moves one pitch along Z each turn
    const f = (((z - (a / (2 * Math.PI)) * th.pitch) / th.pitch) % 1 + 1) % 1
    return base - (base - th.minor) * (1 - Math.abs(2 * f - 1))
  }
  const surface = (rf: (z: number, a: number) => number) => {
  const pos: number[] = []
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d)
  const p = (z: number, a: number) => { const rr = rf(z, a); return [z, rr * Math.cos(a), rr * Math.sin(a)] }
  for (let i = 0; i + 1 < zs.length; i++) {
    for (let j = 0; j < AROUND; j++) {
      const a0 = (j / AROUND) * 2 * Math.PI, a1 = ((j + 1) / AROUND) * 2 * Math.PI
      quad(p(zs[i], a0), p(zs[i], a1), p(zs[i + 1], a1), p(zs[i + 1], a0))
    }
  }
  // the two flat ends
  for (const [z, s] of [[zs[0], -1], [zs.at(-1)!, 1]] as const) {
    for (let j = 0; j < AROUND; j++) {
      const a0 = (j / AROUND) * 2 * Math.PI, a1 = ((j + 1) / AROUND) * 2 * Math.PI
      pos.push(z, 0, 0, ...(s > 0 ? p(z, a0) : p(z, a1)), ...(s > 0 ? p(z, a1) : p(z, a0)))
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  return g
  }
  const g = surface(r)
  g.computeVertexNormals()
  const group = new Group()
  const ink = new LineBasicMaterial({ color: INK })
  group.add(new Mesh(g, new MeshLambertMaterial({
    color: PAPER, flatShading: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  })))
  // the outline's corners from the plain turned shape; a thread's facets cross the mesh at a slant, so its
  // crest and root are drawn as helices instead of being found among the facets
  const plain = surface(z => radiusAt(t, z))
  group.add(new LineSegments(new EdgesGeometry(plain, 28), ink))
  plain.dispose()
  const helix: number[] = []
  for (const th of t.threads) {
    for (const half of [0, 0.5]) { // the crest, then the root half a pitch along
      const turns = (th.z1 - th.z0) / th.pitch + 2
      let last: number[] | null = null
      for (let k = 0; k <= turns * AROUND; k++) {
        const a = (k / AROUND) * 2 * Math.PI
        const z = th.z0 + (half - 1) * th.pitch + (a / (2 * Math.PI)) * th.pitch
        const on = z >= th.z0 && z <= th.z1 && radiusAt(t, z) > th.minor + 0.01
        const rr = r(z, a) * 1.002
        const pt = [z, rr * Math.cos(a), rr * Math.sin(a)]
        if (on && last) helix.push(...last, ...pt)
        last = on ? pt : null
      }
    }
  }
  if (helix.length) {
    const hg = new BufferGeometry()
    hg.setAttribute('position', new Float32BufferAttribute(helix, 3))
    group.add(new LineSegments(hg, ink))
  }
  return group
}

/** The bar it is cut from, as a faint glass rod, so what was taken off shows. */
function bar(t: Turned) {
  const len = t.front - t.back
  const g = new CylinderGeometry(t.bar, t.bar, len, AROUND, 1, true)
  g.rotateZ(Math.PI / 2)
  g.translate(t.back + len / 2, 0, 0)
  const m = new Mesh(g, new MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.06, depthWrite: false, side: DoubleSide }))
  m.renderOrder = 1
  return m
}

type Kind = BackplotMove['kind']
/** The tool path in the upright plane through the centre line, as the side view draws it, seen through the part. */
function paths(moves: BackplotMove[], size: number, flagged: Set<number>) {
  const group = new Group()
  const mat = (kind: Kind, bad: boolean, dim: boolean): Material => {
    const common = { depthTest: false, transparent: true, opacity: dim ? 0.2 : 1 }
    const color = bad ? LATE : kind === 'rapid' ? MUTE : INK
    return kind === 'rapid'
      ? new LineDashedMaterial({ ...common, color, dashSize: size / 120, gapSize: size / 160 })
      : new LineBasicMaterial({ ...common, color })
  }
  const mats = new Map<string, Material>()
  const get = (kind: Kind, bad: boolean, dim: boolean) => {
    const k = `${kind}${bad}${dim}`
    if (!mats.has(k)) mats.set(k, mat(kind, bad, dim))
    return mats.get(k)!
  }
  const sel = new LineBasicMaterial({ color: SEAL_INK, depthTest: false })
  for (const m of moves) {
    const g = new BufferGeometry().setFromPoints(m.pts.map(([x, z]) => new Vector3(z, x / 2, 0)))
    const l = new Line(g, get(m.kind, flagged.has(m.line), false))
    l.renderOrder = m.kind === 'rapid' ? 2 : 3
    l.userData = { line: m.line, kind: m.kind, bad: flagged.has(m.line) }
    if (m.kind === 'rapid') l.computeLineDistances()
    group.add(l)
  }
  const pick = (line: number | null) => {
    const any = line !== null && moves.some(m => m.line === line)
    for (const o of group.children) {
      const d = o.userData as { line: number; kind: Kind; bad: boolean }
      ;(o as Line).material = any && d.line === line ? sel : get(d.kind, d.bad, any)
    }
  }
  const dispose = () => { mats.forEach(m => m.dispose()); sel.dispose() }
  return { group, pick, dispose }
}

/**
 * The backplot in 3D: the part the program leaves, the bar it comes from, and the tool path over it.
 * Read from the same moves as the side view, in the browser; nothing is asked of the server.
 */
export default function Turned3D({ moves, line, flagged }: {
  moves: BackplotMove[]; line: number | null; flagged: Set<number>
}) {
  const box = useRef<HTMLDivElement>(null)
  const part = useMemo(() => turnedPart(moves), [moves])
  const [showPath, setShowPath] = useState(true)
  const [showBar, setShowBar] = useState(true)
  const [turns, setTurns] = useState(0) // bumped by "Reset view"
  const live = useRef<{ draw: () => void; pick: (l: number | null) => void; path: Group; bar: Mesh } | null>(null)

  useEffect(() => {
    if (!box.current || !part) return
    const model = new Group()
    model.add(solid(part))
    const rod = bar(part)
    model.add(rod)
    const size = Math.max(part.front - part.back, part.bar * 2)
    const p = paths(moves, size, flagged)
    // the stage frames what it is given: the part, not the rapids out to the turret's park
    const stage = mountStage(box.current, model, 0.95)
    model.add(p.group)
    live.current = { draw: stage.draw, pick: p.pick, path: p.group, bar: rod }
    return () => { live.current = null; p.dispose(); stage.stop() }
  }, [part, moves, flagged, turns])

  useEffect(() => {
    const l = live.current
    if (!l) return
    l.path.visible = showPath
    l.bar.visible = showBar
    l.pick(line)
    l.draw()
  }, [line, showPath, showBar, part, moves, flagged, turns])

  if (!part) {
    return (
      <div className="bp-draw bp-3d none">
        <p><span>Nothing here is cut on the outside of a bar, so there is no part to show in 3D. The side view still shows the path.</span></p>
      </div>
    )
  }
  const th = part.threads[0]
  return (
    <div className="bp-draw bp-3d">
      <div ref={box} className="bp-stage" role="img"
        aria-label={`3D view of the part the program leaves: ${n(part.front - part.back)} mm long, bar Ø${n(part.bar * 2)}.`} />
      <div className="bp-zoom">
        <label className="btn quiet"><input type="checkbox" checked={showPath} onChange={e => setShowPath(e.target.checked)} /> Tool path</label>
        <label className="btn quiet"><input type="checkbox" checked={showBar} onChange={e => setShowBar(e.target.checked)} /> Bar</label>
        <button className="btn quiet" type="button" onClick={() => setTurns(k => k + 1)}>Reset view</button>
      </div>
      <p className="bp-cap">
        <span>Part {n(part.front - part.back)} mm long</span>
        <span>bar Ø{n(part.bar * 2)}, the largest diameter cut</span>
        {th && <span>thread {n(th.pitch)} mm pitch, {n(th.z1 - th.z0)} mm long</span>}
        {part.inside && <span>inside work not drawn</span>}
        <span className="drag">Drag to turn, scroll to zoom</span>
      </p>
    </div>
  )
}
