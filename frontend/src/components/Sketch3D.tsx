import { useEffect, useRef } from 'react'
import {
  CylinderGeometry, DoubleSide, EdgesGeometry, Group, LatheGeometry, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, Vector2,
} from 'three'
import { INK, PAPER, mountStage } from './stage3d'

export type Profile = {
  segments: [z0: number, z1: number, ro: number, ri: number][] // revolved about the axis, from z = 0
  holes: [n: number, pcd: number, d: number] | null
  holeDepth: number
}

/** The profile as one closed outline in (radius, z): up the outside, back down the bore. */
function outline(segments: Profile['segments']) {
  const pts: Vector2[] = []
  const add = (r: number, z: number) => {
    const last = pts.at(-1)
    if (!last || last.x !== r || last.y !== z) pts.push(new Vector2(r, z))
  }
  add(segments[0][3], 0)
  for (const [z0, z1, ro] of segments) { add(ro, z0); add(ro, z1) }
  for (const [z0, z1, , ri] of [...segments].reverse()) { add(ri, z1); add(ri, z0) }
  pts.push(pts[0].clone())
  return pts
}

/** A white part in ink lines, its holes filled in ink. */
function part({ segments, holes, holeDepth }: Profile) {
  const group = new Group()
  const body = new LatheGeometry(outline(segments), 96)
  group.add(new Mesh(body, new MeshLambertMaterial({ color: PAPER, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })))
  group.add(new LineSegments(new EdgesGeometry(body, 25), new LineBasicMaterial({ color: INK })))
  if (holes) {
    const [n, pcd, d] = holes
    const hole = new CylinderGeometry(d / 2, d / 2, holeDepth + 0.6, 32)
    const fill = new MeshBasicMaterial({ color: INK })
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const m = new Mesh(hole, fill)
      m.position.set(Math.cos(a) * pcd / 2, holeDepth / 2, Math.sin(a) * pcd / 2)
      group.add(m)
    }
  }
  group.rotation.z = -Math.PI / 2 // lie the part on its axis, as it sits in a lathe
  return group
}

/** A turnable 3D sketch of a revolved part. */
export default function Sketch3D({ profile, label }: { profile: Profile; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => (box.current ? mountStage(box.current, part(profile)).stop : undefined), [profile])
  return <div ref={box} className="sketch3d" role="img" aria-label={label} />
}
