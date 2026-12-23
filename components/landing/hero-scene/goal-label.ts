import type { Camera } from "three"

import type { Three } from "./kit"
import type { Orbiter } from "./planets"

/** How long a label outlives the hover, then how long it takes to fade. */
const LINGER_MS = 750
const FADE_MS = 280

/** The label naming a planet's goal, and the timers that let it linger. */
export const createGoalLabel = (
  THREE: Three,
  host: HTMLElement,
  camera: Camera,
) => {
  /**
   * Goal label — HTML over the canvas so it can use the design-system
   * type tokens. Positioned from projected planet coords; pointer-events
   * off so it never steals the hit that owns it.
   *
   * **`nowrap` and a fixed transform**, so the box never reflows when a
   * planet rides the viewport edge — clipping used to look like the label
   * changing shape. Position is clamped to stay fully on-screen instead.
   */
  const label = document.createElement("div")
  label.className =
    "ds-panel ds-font-mono ds-text-primary pointer-events-none absolute z-10 px-2.5 py-1.5 text-[clamp(0.65rem,1.1vw,0.75rem)] uppercase tracking-[0.18em] whitespace-nowrap"
  label.style.background =
    "color-mix(in srgb, var(--ds-abyss) 82%, transparent)"
  label.style.opacity = "0"
  label.style.visibility = "hidden"
  label.style.transition = "opacity 280ms ease"
  label.setAttribute("aria-hidden", "true")
  label.dataset.ds = "ds-panel ds-font-mono ds-text-primary"

  const worldPos = new THREE.Vector3()
  /** Planet the label is still tracking through a desktop linger/fade. */
  let labeled: Orbiter | null = null
  let lingerTimer: number | null = null
  let fadeTimer: number | null = null

  const clearHideTimers = () => {
    if (lingerTimer !== null) {
      window.clearTimeout(lingerTimer)
      lingerTimer = null
    }
    if (fadeTimer !== null) {
      window.clearTimeout(fadeTimer)
      fadeTimer = null
    }
  }

  const finishHide = () => {
    labeled = null
    label.textContent = ""
    label.style.opacity = "0"
    label.style.visibility = "hidden"
  }

  /**
   * Hide immediately (drag / empty tap) or linger then fade (desktop
   * unhover). Text stays until the fade ends — clearing it first left a
   * tiny empty bordered panel, the residual black box.
   */
  const hide = (immediate = false) => {
    clearHideTimers()
    if (!labeled) {
      finishHide()
      return
    }
    if (immediate) {
      label.style.transition = "none"
      finishHide()
      requestAnimationFrame(() => {
        label.style.transition = "opacity 280ms ease"
      })
      return
    }
    lingerTimer = window.setTimeout(() => {
      lingerTimer = null
      label.style.opacity = "0"
      fadeTimer = window.setTimeout(() => {
        fadeTimer = null
        finishHide()
      }, FADE_MS)
    }, LINGER_MS)
  }

  const show = (orbiter: Orbiter) => {
    clearHideTimers()
    labeled = orbiter
    label.style.visibility = "visible"
    label.textContent = orbiter.goal
    label.style.opacity = "1"
  }

  /** Keep the label above its planet. Called every frame, and on show. */
  const place = () => {
    if (!labeled) return
    labeled.planet.getWorldPosition(worldPos)
    worldPos.project(camera)
    if (worldPos.z > 1) return

    const x = (worldPos.x * 0.5 + 0.5) * host.clientWidth
    const y = (-worldPos.y * 0.5 + 0.5) * host.clientHeight
    const pad = 10
    const lw = label.offsetWidth || 0
    const lh = label.offsetHeight || 0
    /*
      Keep the full box on-screen without changing its size. Centred above
      the planet, then nudged inward when that would clip at an edge.
    */
    const left = Math.min(
      Math.max(x, pad + lw / 2),
      host.clientWidth - pad - lw / 2,
    )
    const top = Math.min(
      Math.max(y - 12, pad + lh),
      host.clientHeight - pad,
    )
    label.style.left = `${left}px`
    label.style.top = `${top}px`
    label.style.transform = "translate(-50%, -100%)"
  }

  return { element: label, show, hide, place, clearHideTimers }
}

export type GoalLabel = ReturnType<typeof createGoalLabel>
