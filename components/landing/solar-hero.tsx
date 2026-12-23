"use client"

import { useEffect, useRef } from "react"

import { COMPACT_SCENE, SCENE, type SceneConfig } from "./hero-scene/config"
import { mountHeroScene } from "./hero-scene/scene"

/* ------------------------------------------------------------------ *
 * Solarity hero — a draggable sun with orbiting rings.
 *
 * The scene is the product metaphor, not decoration
 * (see solarity/docs/product-and-design.md §5):
 *
 *   Sun    → you
 *   Ring   → one active goal
 *   Planet → that goal's state today (lit = checked in)
 *   Star   → permanent progress from goals already achieved
 *
 * Everything tunable lives in hero-scene/config.ts. Change numbers there;
 * the build functions read from it and nothing else hardcodes.
 * hero-scene/scene.ts puts the pieces together and runs the loop.
 *
 * ## What makes this read as a body rather than a diagram
 *
 * Three decisions, and they are the whole difference:
 *
 * 1. **The sun is a real light and the planets are really lit.** Every body
 *    used to be `MeshBasicMaterial` — unlit, flat, the same brightness on the
 *    side facing the sun as on the side facing away. A `PointLight` at the
 *    origin and `MeshStandardMaterial` on the planets gives each one a genuine
 *    terminator, so a planet passing behind the sun goes to a crescent on its
 *    own. One light and four meshes: the cost is nothing and it is the single
 *    biggest change to how the scene reads.
 *
 * 2. **Glow is a sprite, not a shell.** The old bloom was three back-facing
 *    icosahedrons at increasing radius, which produces a hard-edged disc
 *    because a sphere's silhouette is a circle with a definite edge. A radial
 *    gradient on a camera-facing sprite has no edge at all, which is what
 *    light actually looks like.
 *
 * 3. **No postprocessing.** A real bloom pass means an `EffectComposer`, two
 *    extra render targets and a blur at device pixel ratio — 2 to 3ms a frame
 *    on a phone, for an effect the sprite approximates at roughly zero. This
 *    is a landing page that has to open fast on the device most people will
 *    first see it on.
 * ------------------------------------------------------------------ */

export type SolarHeroProps = {
  /** Phone layout: fewer particles, centred composition. */
  compact?: boolean
  className?: string
  /** Override the scene entirely. Falls back to SCENE / COMPACT_SCENE. */
  config?: SceneConfig
}

export const SolarHero = ({
  compact = false,
  className = "",
  config,
}: SolarHeroProps) => {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const scene = config ?? (compact ? COMPACT_SCENE : SCENE)
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches

    let disposed = false
    let cleanup: (() => void) | null = null

    const boot = async () => {
      const THREE = await import("three")
      if (disposed || !hostRef.current) return
      cleanup = mountHeroScene({ THREE, host, scene, reduceMotion })
    }

    void boot()

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [compact, config])

  return (
    <div
      ref={hostRef}
      className={className}
      role="img"
      aria-label="Solarity, drawn as a solar system: a sun at the centre with four orbiting goals. Hover or tap a planet to see its goal. Drag to rotate."
    />
  )
}
