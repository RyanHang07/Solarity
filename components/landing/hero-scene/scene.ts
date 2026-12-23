import type { SceneConfig } from "./config"
import { createGoalLabel } from "./goal-label"
import type { SceneKit, Three } from "./kit"
import { buildPlanets } from "./planets"
import { createPointerControls } from "./pointer"
import { buildStars } from "./stars"
import { buildSun } from "./sun"

type SceneOptions = {
  THREE: Three
  host: HTMLElement
  scene: SceneConfig
  reduceMotion: boolean
}

/** Draws the scene into `host` and runs it. Returns what tears it down. */
export const mountHeroScene = ({
  THREE,
  host,
  scene,
  reduceMotion,
}: SceneOptions): (() => void) => {
  /* ---------------- renderer ---------------- */

  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  })

  /**
   * **1.75 rather than 2, and it is a considered number.**
   *
   * Fill rate is the whole cost of this scene: additive sprites and a
   * thousand points, all of them overdrawing. Going from DPR 2 to 1.75
   * removes about a quarter of the pixels for a difference nobody can see
   * on a display where the type is already antialiased by the browser.
   */
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.setSize(host.clientWidth, host.clientHeight, false)

  const canvas = renderer.domElement
  canvas.style.width = "100%"
  canvas.style.height = "100%"
  canvas.style.display = "block"
  /**
   * **`pan-y`, not `none`, and `none` made the landing page unscrollable.**
   *
   * This canvas is `absolute inset-0` inside a `min-h-[100dvh]` hero, so on
   * a phone it covers the entire first screen. `touch-action: none` tells
   * the browser to send every touch here and never scroll, which is correct
   * for the app's galaxy — that one pans and zooms and owns the gesture —
   * and catastrophic here: the first screen is the whole screen, so a
   * visitor's first swipe went into rotating a decoration and the page
   * appeared frozen.
   *
   * `pan-y` keeps vertical scrolling with the browser and leaves horizontal
   * movement to the drag handler in `pointer.ts`, which is the axis it actually uses.
   * The scene still rotates under a finger; the page still scrolls under
   * one.
   *
   * Worth stating because the two canvases look alike and the correct value
   * is opposite in each: **an interactive surface that fills the viewport
   * must give one axis back, or it is a scroll trap.**
   */
  canvas.style.touchAction = "pan-y"
  canvas.style.cursor = "grab"
  canvas.setAttribute("aria-hidden", "true")

  host.style.position = "relative"
  host.replaceChildren(canvas)

  const world = new THREE.Scene()

  const camera = new THREE.PerspectiveCamera(
    scene.camera.fov,
    host.clientWidth / Math.max(host.clientHeight, 1),
    0.1,
    200,
  )
  camera.position.set(0, scene.camera.height, scene.camera.distance)
  camera.lookAt(0, 0, 0)

  /**
   * **The composition, applied to the projection rather than to the
   * scene.** Moving the objects would move them relative to each other and
   * to the light; shifting the camera's view offset slides the whole frame,
   * which is what a photographer does with a shift lens. The sun stays the
   * centre of its own system and stops being the centre of the picture.
   */
  const applyOffset = (w: number, h: number) => {
    if (scene.offset.x === 0 && scene.offset.y === 0) return
    camera.setViewOffset(
      w,
      h,
      -scene.offset.x * w,
      -scene.offset.y * h,
      w,
      h,
    )
  }

  /** Everything the user drags lives under this. */
  const system = new THREE.Group()
  world.add(system)

  /* ---------------- disposal bookkeeping ---------------- */

  const disposables: Array<{ dispose: () => void }> = []
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item)
    return item
  }

  const kit: SceneKit = {
    THREE,
    track,
    maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
  }

  /* ---------------- contents ---------------- */

  const sun = buildSun(kit, scene, world, system)
  const orbiters = buildPlanets(kit, scene, system)
  buildStars(kit, scene, world)

  /* ---------------- interaction ---------------- */

  const label = createGoalLabel(THREE, host, camera)
  host.append(label.element)
  const pointer = createPointerControls({
    THREE,
    canvas,
    camera,
    scene,
    orbiters,
    label,
  })

  /* ---------------- resize ---------------- */

  const resize = () => {
    const w = host.clientWidth
    const h = Math.max(host.clientHeight, 1)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.clearViewOffset()
    applyOffset(w, h)
    camera.updateProjectionMatrix()
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  /* ---------------- loop ---------------- */

  let frame = 0
  let last = performance.now()
  let running = false

  const render = (now: number) => {
    frame = requestAnimationFrame(render)

    // Clamp dt so a backgrounded tab doesn't jump the scene on return.
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now

    pointer.coast(reduceMotion ? 0 : scene.autoSpin * dt)
    const { yaw, pitch } = pointer.rotation()
    system.rotation.y = yaw
    system.rotation.x = pitch

    for (const orbiter of orbiters) {
      if (!reduceMotion) orbiter.angle += orbiter.speed * dt
      orbiter.planet.position.set(
        Math.cos(orbiter.angle) * orbiter.radius,
        Math.sin(orbiter.angle) * orbiter.radius,
        0,
      )
    }

    label.place()

    // Slow counter-rotation on the sun so the corona shimmers.
    if (!reduceMotion) sun.rotation.y -= dt * 0.08

    renderer.render(world, camera)
  }

  const start = () => {
    if (running) return
    running = true
    last = performance.now()
    frame = requestAnimationFrame(render)
  }
  const stop = () => {
    if (!running) return
    running = false
    cancelAnimationFrame(frame)
  }

  /**
   * **Two reasons to stop, and both matter on a phone.**
   *
   * A hidden tab is the obvious one and the single biggest battery lever.
   * Scrolled past is the one a landing page specifically needs: this is a
   * long page, the hero leaves the viewport almost immediately, and a
   * WebGL scene rendering behind three screens of copy is pure drain.
   */
  const onVisibility = () => {
    if (document.hidden) stop()
    else if (visible) start()
  }
  document.addEventListener("visibilitychange", onVisibility)

  let visible = true
  const seen = new IntersectionObserver(
    ([entry]) => {
      visible = entry?.isIntersecting ?? true
      if (visible && !document.hidden) start()
      else stop()
    },
    { rootMargin: "120px" },
  )
  seen.observe(host)

  start()

  return () => {
    stop()
    label.clearHideTimers()
    document.removeEventListener("visibilitychange", onVisibility)
    seen.disconnect()
    observer.disconnect()
    pointer.dispose()
    for (const item of disposables) item.dispose()
    renderer.dispose()
    host.replaceChildren()
  }
}
