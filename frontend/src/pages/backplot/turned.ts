import type { BackplotMove } from '../../types'

/**
 * The part a lathe program leaves behind, worked out from its tool path: at each point along the bar,
 * the metal stops at the deepest the tool tip went there. Outside turning only; drills and boring tools
 * are left out (inside work would need the bar's bore, which the program does not say).
 */
export type Turned = {
  zs: number[]; rs: number[] // the outside, back (chuck side) to front, radius at each Z
  bar: number // the bar's radius, taken as the largest the tool cut at
  back: number; front: number // where the part is cut off and where its face is
  threads: { z0: number; z1: number; minor: number; pitch: number }[]
  inside: boolean // inside work was left out
}

const NOSE = 0.2 // half a typical tool tip (0.4 mm nose): a straight plunge leaves a groove this wide each side

// not Math.max(...list): a long program has more points than a call can take arguments
const most = (list: number[], from = -Infinity) => list.reduce((a, b) => Math.max(a, b), from)
const least = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity)

type Seg = { r0: number; z0: number; r1: number; z1: number }
/**
 * Tools that work inside a bore. After a cut along the bar a tool backs away from the metal: outwards when
 * turning the outside, towards the centre line when boring. Each tool goes by what it does most.
 */
function boringTools(moves: BackplotMove[], segs: (m: BackplotMove) => Seg[]) {
  const votes = new Map<number, number>()
  let along = false, tool = -1
  for (const m of moves) {
    if (m.tool !== tool) { tool = m.tool; along = false }
    for (const s of segs(m)) {
      const dr = s.r1 - s.r0
      if (along && Math.abs(dr) > 1e-6) { votes.set(tool, (votes.get(tool) ?? 0) + Math.sign(dr)); along = false }
      if (m.kind !== 'rapid' && Math.abs(s.z1 - s.z0) > Math.max(0.5, Math.abs(dr))) along = true
    }
  }
  return [...votes].filter(([, v]) => v < 0).map(([t]) => t)
}

export function turnedPart(moves: BackplotMove[]): Turned | null {
  const segs = (m: BackplotMove) => m.pts.slice(1).map((q, i) => {
    const p = m.pts[i]
    return { r0: Math.abs(p[0]) / 2, z0: p[1], r1: Math.abs(q[0]) / 2, z1: q[1], low: Math.min(p[0], q[0]) / 2 }
  })
  // a tool that feeds along the centre line into the part, past its faced end, is drilling; a contour that
  // starts on the centre line (a ball or a point) only comes up to the face
  const faced = most(moves.filter(m => m.kind === 'cut').flatMap(segs)
    .filter(s => s.z0 === s.z1 && s.low < 0.05).map(s => s.z0), 0)
  const drills = new Set(moves.filter(m => m.kind === 'cut' && segs(m).some(s =>
    s.r0 < 0.5 && s.r1 < 0.5 && Math.abs(s.z1 - s.z0) > 0.5 && Math.min(s.z0, s.z1) < faced - 0.5)).map(m => m.tool))
  const inner = new Set([...drills, ...boringTools(moves, segs)])
  const cuts = moves.filter(m => m.kind !== 'rapid' && !inner.has(m.tool))
  const all = cuts.flatMap(segs)
  if (!all.length) return null

  // the ends: a cut to the centre near the front faces the part, one near the back parts it off
  const zAll = all.flatMap(s => [s.z0, s.z1])
  const zmin = least(zAll), zmax = most(zAll), mid = (zmin + zmax) / 2
  // (a face or part-off usually runs a little past the centre, to X-1 or so)
  const centre = all.filter(s => s.z0 === s.z1 && s.low < 0.05).map(s => s.z0)
  const faces = centre.filter(z => z > mid), offs = centre.filter(z => z <= mid)
  const front = faces.length ? least(faces) : zmax
  const back = offs.length ? most(offs) : zmin
  if (front - back < 0.5) return null

  const inPart = (z: number) => z > back + 1e-6 && z < front - 1e-6
  const radii = all.flatMap(s => [inPart(s.z0) ? s.r0 : 0, inPart(s.z1) ? s.r1 : 0])
  const bar = most(radii) || most(all.flatMap(s => [s.r0, s.r1]))

  // the outside, sampled finely along Z; threads are drawn on top of it, not cut into it here
  const dz = Math.max(0.02, (front - back) / 4000)
  const n = Math.ceil((front - back) / dz) + 1
  const r = new Array<number>(n).fill(bar)
  const at = (z: number) => (z - back) / dz
  const lower = (i: number, v: number) => { if (i >= 0 && i < n) r[i] = Math.min(r[i], v) }
  const threads: Turned['threads'] = []
  for (const m of cuts) {
    for (const s of segs(m)) {
      if (m.kind === 'thread') {
        if (Math.abs(s.z1 - s.z0) > Math.abs(s.r1 - s.r0) && m.pitch) {
          threads.push({ z0: Math.min(s.z0, s.z1), z1: Math.max(s.z0, s.z1), minor: Math.min(s.r0, s.r1), pitch: m.pitch })
        }
        continue
      }
      if (Math.abs(s.z1 - s.z0) < 1e-9) {
        // a plunge: not the face or the part-off, which make the ends
        if (!inPart(s.z0)) continue
        const v = Math.min(s.r0, s.r1)
        for (let i = Math.ceil(at(s.z0 - NOSE)); i <= Math.floor(at(s.z0 + NOSE)); i++) lower(i, v)
        continue
      }
      const [za, ra, zb, rb] = s.z0 < s.z1 ? [s.z0, s.r0, s.z1, s.r1] : [s.z1, s.r1, s.z0, s.r0]
      for (let i = Math.max(0, Math.ceil(at(za) - 1e-6)); i <= Math.min(n - 1, Math.floor(at(zb) + 1e-6)); i++) {
        lower(i, ra + (rb - ra) * ((back + i * dz - za) / (zb - za)))
      }
    }
  }

  // passes of one thread overlap: one thread each, at its deepest pass, within the part
  const merged: Turned['threads'] = []
  for (const t of threads.sort((a, b) => a.z0 - b.z0)) {
    const last = merged.at(-1)
    if (last && t.z0 <= last.z1 && t.pitch === last.pitch) {
      last.z1 = Math.max(last.z1, t.z1); last.minor = Math.min(last.minor, t.minor)
    } else merged.push({ ...t })
  }
  const kept = merged
    .map(t => ({ ...t, z0: Math.max(t.z0, back), z1: Math.min(t.z1, front) }))
    .filter(t => t.z1 - t.z0 > t.pitch / 2)

  // only where the outline bends: a plain diameter needs two points, not a thousand
  const zs: number[] = [], rs: number[] = []
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1 || Math.abs(r[i - 1] + r[i + 1] - 2 * r[i]) > 1e-4) {
      zs.push(Math.min(back + i * dz, front)); rs.push(r[i])
    }
  }
  return { zs, rs, bar, back, front, threads: kept, inside: inner.size > 0 }
}

/** The outside's radius at z, between the sampled points. */
export function radiusAt(t: Turned, z: number) {
  const { zs, rs } = t
  let lo = 0, hi = zs.length - 1
  if (z <= zs[0]) return rs[0]
  if (z >= zs[hi]) return rs[hi]
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (zs[m] <= z) lo = m; else hi = m }
  const k = (z - zs[lo]) / (zs[hi] - zs[lo] || 1)
  return rs[lo] + (rs[hi] - rs[lo]) * k
}
