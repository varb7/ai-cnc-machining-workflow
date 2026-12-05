import {
  AmbientLight, Box3, BufferGeometry, DirectionalLight, Line, Mesh, PerspectiveCamera, Scene, Sphere,
  Vector3, WebGLRenderer, type Object3D,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

// the plate's own colours: a white part, drawn in ink lines
export const INK = 0x16181a
export const PAPER = 0xffffff

/**
 * Puts a model on a turnable stage inside el: lit like paper, framed to fit, drawn only when it
 * moves (no loop running in the background). closeness scales the camera distance against the bounding
 * sphere: under 1 for long parts that leave the sphere half empty. Returns draw, for a change made to the
 * model afterwards, and stop, the clean-up, which frees the model too.
 */
export function mountStage(el: HTMLElement, model: Object3D, closeness = 0.78) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  el.append(renderer.domElement)
  renderer.domElement.setAttribute('aria-hidden', 'true')

  const scene = new Scene()
  scene.add(new AmbientLight(PAPER, 1.5))
  const sun = new DirectionalLight(PAPER, 2.2)
  sun.position.set(-1, 2.5, 2)
  scene.add(sun)
  scene.add(model)

  const sphere = new Box3().setFromObject(model).getBoundingSphere(new Sphere())
  const radius = sphere.radius || 1
  const camera = new PerspectiveCamera(26, 1, radius / 50, radius * 40)
  const dist = radius / Math.sin((26 * Math.PI) / 360) * closeness
  camera.position.copy(new Vector3(0.9, 0.75, 1.5).normalize().multiplyScalar(dist).add(sphere.center))
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(sphere.center)
  controls.enablePan = false
  controls.minDistance = dist * 0.3
  controls.maxDistance = dist * 2.5
  const draw = () => renderer.render(scene, camera)
  controls.addEventListener('change', draw)
  controls.update()
  // after update(), which reads the camera's angle; on a phone a vertical swipe scrolls the page
  // and a sideways drag turns the part
  if (matchMedia('(pointer: coarse)').matches) {
    controls.minPolarAngle = controls.maxPolarAngle = controls.getPolarAngle()
    renderer.domElement.style.touchAction = 'pan-y'
  }

  let framed = false
  const fit = () => {
    const w = el.clientWidth, h = el.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    // the first time it has a size: a box taller than wide (a phone) needs the camera further back to fit across
    if (!framed) {
      framed = true
      const k = Math.max(1, h / w)
      camera.position.sub(sphere.center).multiplyScalar(k).add(sphere.center)
      controls.maxDistance *= k
    }
    camera.updateProjectionMatrix()
    draw()
  }
  const ro = new ResizeObserver(fit)
  ro.observe(el)
  fit()
  const stop = () => {
    ro.disconnect()
    controls.dispose()
    model.traverse(o => {
      if (o instanceof Mesh || o instanceof Line) { // LineSegments are Lines too
        ;(o.geometry as BufferGeometry).dispose()
        ;(o.material as { dispose(): void }).dispose()
      }
    })
    renderer.dispose()
    renderer.domElement.remove()
  }
  return { draw, stop }
}
