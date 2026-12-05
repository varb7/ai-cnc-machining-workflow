import { useEffect, useRef } from 'react'
import {
  AmbientLight, BufferGeometry, CylinderGeometry, DirectionalLight, DoubleSide, EdgesGeometry, Group, LatheGeometry,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Scene, Sphere,
  Vector2, Vector3, WebGLRenderer, Box3,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

// the plate's own colours: a white part, drawn in ink lines, its holes filled in ink
const INK = 0x16181a
const PAPER = 0xffffff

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

/** A turnable 3D sketch of a revolved part. Draws only when it changes: no loop running in the background. */
export default function Sketch3D({ profile, label }: { profile: Profile; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const renderer = new WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    el.append(renderer.domElement)
    renderer.domElement.setAttribute('aria-hidden', 'true')

    const scene = new Scene()
    scene.add(new AmbientLight(PAPER, 1.5))
    const sun = new DirectionalLight(PAPER, 2.2)
    sun.position.set(-1, 2.5, 2)
    scene.add(sun)
    const model = part(profile)
    scene.add(model)

    const sphere = new Box3().setFromObject(model).getBoundingSphere(new Sphere())
    const camera = new PerspectiveCamera(26, 1, 1, sphere.radius * 40)
    const dist = sphere.radius / Math.sin((26 * Math.PI) / 360) * 0.78
    camera.position.copy(new Vector3(0.9, 0.75, 1.5).normalize().multiplyScalar(dist).add(sphere.center))
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(sphere.center)
    controls.enablePan = false
    controls.minDistance = dist * 0.5
    controls.maxDistance = dist * 2.5
    const draw = () => renderer.render(scene, camera)
    controls.addEventListener('change', draw)
    controls.update()

    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      draw()
    }
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    return () => {
      ro.disconnect()
      controls.dispose()
      model.traverse(o => {
        if (o instanceof Mesh || o instanceof LineSegments) {
          ;(o.geometry as BufferGeometry).dispose()
          ;(o.material as { dispose(): void }).dispose()
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [profile])
  return <div ref={box} className="sketch3d" role="img" aria-label={label} />
}
