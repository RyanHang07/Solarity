import type { Camera } from "three"

import type { SceneConfig } from "./config"
import type { GoalLabel } from "./goal-label"
import type { Three } from "./kit"
import type { Orbiter } from "./planets"

/** Movement past this (css px) turns a press into a drag. */
const DRAG_THRESHOLD = 8

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

type PointerOptions = {
  THREE: Three
  canvas: HTMLCanvasElement
  camera: Camera
  scene: SceneConfig
  orbiters: Orbiter[]
  label: GoalLabel
}

/** Drag to rotate, hover or tap a planet to name its goal. */
export const createPointerControls = ({
  THREE,
  canvas,
  camera,
  scene,
  orbiters,
  label,
}: PointerOptions) => {
  let yaw = 0.35
  let pitch = 0.28
  let yawVelocity = 0
  let pitchVelocity = 0
  let dragging = false
  let pointerId: number | null = null
  let lastX = 0
  let lastY = 0
  let downX = 0
  let downY = 0

  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()
  const planetMeshes = orbiters.map((orbiter) => orbiter.body)
  let hovered: Orbiter | null = null
  /** Sticky label from a touch tap until the next empty tap / drag. */
  let pinned: Orbiter | null = null
  const finePointer = window.matchMedia(
    "(hover: hover) and (pointer: fine)",
  ).matches

  const hideGoal = (immediate = false) => {
    hovered = null
    pinned = null
    label.hide(immediate)
    if (!dragging) canvas.style.cursor = "grab"
  }

  const showGoal = (orbiter: Orbiter) => {
    hovered = orbiter
    label.show(orbiter)
    label.place()
    if (!dragging && finePointer) canvas.style.cursor = "pointer"
  }

  const hitPlanet = (clientX: number, clientY: number): Orbiter | null => {
    const rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointerNdc, camera)
    const hits = raycaster.intersectObjects(planetMeshes, false)
    const mesh = hits[0]?.object
    if (!mesh) return null
    return orbiters.find((o) => o.body === mesh) ?? null
  }

  const onPointerDown = (event: PointerEvent) => {
    pointerId = event.pointerId
    dragging = false
    downX = event.clientX
    downY = event.clientY
    lastX = event.clientX
    lastY = event.clientY
    yawVelocity = 0
    pitchVelocity = 0
    canvas.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent) => {
    if (pointerId !== null && event.pointerId === pointerId) {
      const dx = event.clientX - lastX
      const dy = event.clientY - lastY
      const total =
        Math.hypot(event.clientX - downX, event.clientY - downY)

      if (!dragging && total >= DRAG_THRESHOLD) {
        dragging = true
        hideGoal(true)
        canvas.style.cursor = "grabbing"
      }

      if (dragging) {
        lastX = event.clientX
        lastY = event.clientY
        yawVelocity = dx * 0.005
        pitchVelocity = dy * 0.004
        yaw += yawVelocity
        pitch = clamp(
          pitch + pitchVelocity,
          -scene.maxPitch,
          scene.maxPitch,
        )
        return
      }
    }

    /*
      **Hover only on fine pointers, and only on the planet body.**
      Coarse/touch uses tap-to-show below — synthesised hover on a phone
      would flash a label under a finger that cannot leave it.
    */
    if (!finePointer || dragging || pointerId !== null) return

    const hit = hitPlanet(event.clientX, event.clientY)
    if (!hit) {
      if (hovered && !pinned) hideGoal()
      else if (!pinned) canvas.style.cursor = "grab"
      return
    }
    showGoal(hit)
  }

  const endDrag = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return
    const wasDragging = dragging
    const x = event.clientX
    const y = event.clientY
    dragging = false
    pointerId = null
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId)
    }
    canvas.style.cursor = "grab"

    /*
      **Tap to show on touch.** A press that never crossed the drag
      threshold is a deliberate planet pick — pin the label until the
      next empty tap or a drag. Fine-pointer hover already owns desktop.
    */
    if (wasDragging || finePointer) return

    const hit = hitPlanet(x, y)
    if (!hit) {
      hideGoal(true)
      return
    }
    pinned = hit
    showGoal(hit)
  }

  canvas.addEventListener("pointerdown", onPointerDown)
  canvas.addEventListener("pointermove", onPointerMove)
  canvas.addEventListener("pointerup", endDrag)
  canvas.addEventListener("pointercancel", endDrag)
  const onPointerLeave = () => {
    if (finePointer && !pinned && !dragging) hideGoal()
  }
  canvas.addEventListener("pointerleave", onPointerLeave)

  /** Let a released drag coast to a stop, then add the idle spin. */
  const coast = (idleSpin: number) => {
    if (dragging) return
    yaw += yawVelocity
    pitch = clamp(pitch + pitchVelocity, -scene.maxPitch, scene.maxPitch)
    yawVelocity *= scene.damping
    pitchVelocity *= scene.damping
    if (Math.abs(yawVelocity) < 1e-5) yawVelocity = 0
    if (Math.abs(pitchVelocity) < 1e-5) pitchVelocity = 0

    yaw += idleSpin
  }

  const dispose = () => {
    canvas.removeEventListener("pointerdown", onPointerDown)
    canvas.removeEventListener("pointermove", onPointerMove)
    canvas.removeEventListener("pointerup", endDrag)
    canvas.removeEventListener("pointercancel", endDrag)
    canvas.removeEventListener("pointerleave", onPointerLeave)
  }

  return { coast, rotation: () => ({ yaw, pitch }), dispose }
}
