/** Design-system palette, as Three.js hex ints. Mirrors app/design-system.css. */
export const PALETTE = {
  flame: 0xffb162,
  truffle: 0xa35139,
  oatmeal: 0xc9c1b1,
  palladian: 0xeee9df,
} as const

export type SceneConfig = {
  /** Sun core radius in world units. Everything else scales off this. */
  sunRadius: number
  /**
   * The soft light around the core, as a multiple of `sunRadius`.
   *
   * One camera-facing sprite with a radial-gradient texture. See the header
   * for why this replaced stacked back-facing shells.
   */
  sunGlowScale: number
  /** Loose particles forming the corona. */
  coronaCount: number
  coronaSpread: number
  /**
   * How far the light reaches, and how hard it falls off.
   *
   * `decay: 2` is physically correct inverse-square and looks wrong here —
   * the outer rings go black. Softer decay is a lie that reads as truth,
   * which is the usual trade in a scene lit by one lamp.
   */
  light: { intensity: number; distance: number; decay: number }
  /** One entry per ring. `tilt` is radians off the ecliptic. */
  rings: ReadonlyArray<{
    radius: number
    tilt: number
    /** Dots drawn along the orbit path. */
    dots: number
    dotSize: number
    opacity: number
    color: number
    /** Radians per second. Negative reverses direction. */
    speed: number
    /** Where the planet starts, in radians. */
    phase: number
    planetRadius: number
    planetColor: number
    /** Lit planets glow — the "checked in today" state. */
    lit: boolean
    /** Arbitrary goal shown on hover / tap. Landing copy only. */
    goal: string
  }>
  /** Background achievement stars. */
  starCount: number
  starInner: number
  starOuter: number
  starSize: number
  /** Idle rotation, radians per second. */
  autoSpin: number
  /** How fast drag momentum decays. Lower = more slippery. */
  damping: number
  /** Vertical tilt clamp so the scene never flips upside down. */
  maxPitch: number
  camera: { fov: number; distance: number; height: number }
  /**
   * Where the sun sits in the frame, in viewport-relative units.
   *
   * **This is the composition, and it is why the hero stops looking like a
   * diagram.** `0` centres it. Pushing it right and letting the rings run off
   * the edge is what makes the viewer feel *near* something rather than
   * presented with it — the reference this was drawn from crops its planet by
   * about a third.
   */
  offset: { x: number; y: number }
}

/* ------------------------------------------------------------------ *
 * Scale, and the one number everything else is a ratio of.
 *
 * **The sun is 3.9 against a visible half-height of about 5.3**, so its disc
 * is 73% of the frame's height and about 41% of a 16:9 desktop's width.
 * Offset right, the far limb leaves the viewport. That crop is the whole
 * effect: a body you are near, not a diagram you are shown.
 *
 * **These numbers were computed against the frustum, not guessed.** The first
 * attempt used a sun of 3.2 and an offset of 0.42, which arithmetic said would
 * put a 34%-of-width disc at 92% across — a small sun hiding at the edge
 * rather than a large one cropped by it. `tan(fov/2) × distance` is one line
 * and it settles this before anything is rendered. The second attempt went to
 * 4.4 and read *too* big at 82% of the frame's height; 3.9 is that correction,
 * and it is a computed 12% rather than a nudge because the same line says what
 * 12% buys.
 *
 * **The rings are deliberately tight**, 1.26× to 2.05× the sun's radius rather
 * than the 2.6× to 6.6× they were. Two things follow, and the second is the
 * reason:
 *
 *   * the outer ring stops leaving the frame vertically on a phone, which is
 *     what made the old scene collapse to a dot at 390px wide
 *   * the planets stay *near* the sun, so they read as belonging to it. Wide
 *     orbits put them in empty sky where they look like unrelated dots
 *
 * Ratios, so changing `sunRadius` alone rescales the whole system coherently.
 * ------------------------------------------------------------------ */
const SUN = 3.9

export const SCENE: SceneConfig = {
  sunRadius: SUN,
  /**
   * **2.6, down from 7.5, because it multiplies a radius that nearly
   * quadrupled.** Left alone the glow sprite would be 33 units across against
   * a half-width of 9.5 and wash the entire frame flat — the failure mode of
   * every bloom that is tuned once and then inherited by a bigger object.
   */
  sunGlowScale: 2.6,
  coronaCount: 420,
  coronaSpread: SUN * 1.18,

  light: { intensity: 42, distance: 34, decay: 1.35 },

  rings: [
    {
      radius: SUN * 1.26,
      tilt: 0.0,
      dots: 190,
      dotSize: 0.05,
      opacity: 0.55,
      color: PALETTE.oatmeal,
      speed: 0.2,
      phase: 0.4,
      planetRadius: SUN * 0.09,
      planetColor: PALETTE.flame,
      lit: true,
      goal: "Morning run",
    },
    {
      radius: SUN * 1.52,
      tilt: 0.22,
      dots: 240,
      dotSize: 0.045,
      opacity: 0.4,
      color: PALETTE.oatmeal,
      speed: -0.13,
      phase: 2.1,
      planetRadius: SUN * 0.11,
      planetColor: PALETTE.palladian,
      lit: true,
      goal: "Read twenty pages",
    },
    {
      radius: SUN * 1.78,
      tilt: -0.16,
      dots: 300,
      dotSize: 0.042,
      opacity: 0.3,
      color: PALETTE.oatmeal,
      speed: 0.095,
      phase: 4.2,
      planetRadius: SUN * 0.075,
      planetColor: PALETTE.truffle,
      lit: false,
      goal: "No sugar today",
    },
    {
      radius: SUN * 2.05,
      tilt: 0.34,
      dots: 360,
      dotSize: 0.038,
      opacity: 0.22,
      color: PALETTE.oatmeal,
      speed: -0.065,
      phase: 5.6,
      planetRadius: SUN * 0.058,
      planetColor: PALETTE.oatmeal,
      lit: false,
      goal: "Write for thirty minutes",
    },
  ],

  starCount: 900,
  /** Clear of the outer ring at 9.0, so no star ever sits inside the system. */
  starInner: 13,
  starOuter: 48,
  starSize: 0.11,

  autoSpin: 0.028,
  damping: 0.94,
  maxPitch: 0.62,
  camera: { fov: 38, distance: 15.5, height: 3.1 },

  /**
   * **Far right and slightly high**, so the core sits near the outer third and
   * leaves the frame. The copy lives on the left, over the part of the sky the
   * light has not reached — which is what the scrim's left-to-right gradient
   * is shaped around.
   */
  offset: { x: 0.35, y: -0.05 },
}

/**
 * The phone build.
 *
 * **Fewer particles, fewer dots, and a tighter camera** — but the same four
 * rings, because dropping one changes what the picture *says*. The costs that
 * matter on a phone are fill rate and point count, not object count.
 *
 * Centred rather than offset: at 390px wide there is no room for a subject on
 * one side and type on the other, so the composition stacks instead.
 */
export const COMPACT_SCENE: SceneConfig = {
  ...SCENE,
  coronaCount: 180,
  /**
   * **Smaller than the desktop's, not larger**, which is the opposite of what
   * it was. A portrait viewport is narrow, so a glow measured in world units
   * covers far more of it: at 2.6 the skirt spanned 205% of a 390px screen and
   * turned the whole hero into an orange wash. 2.0 keeps the halo inside the
   * frame it is lighting.
   */
  sunGlowScale: 2,
  rings: SCENE.rings.map((ring) => ({
    ...ring,
    dots: Math.round(ring.dots * 0.55),
  })),
  starCount: 380,
  /**
   * **Pulled back, not scaled down.** Shrinking the sun for a small screen is
   * the instinct and it is wrong: the subject would end up the same apparent
   * size as the body copy and the composition would have no focus at all.
   * Moving the camera keeps the sun dominant and simply fits more of the
   * outer ring, which is the version that survives a 390px viewport.
   */
  camera: { fov: 44, distance: 22, height: 2.4 },
  /**
   * **High and barely off-centre.** The phone layout stacks — sun above, copy
   * below, with a bottom-up scrim — so the crop moves from the right edge to
   * the bottom one and the sun keeps a whole side of clean sky.
   */
  offset: { x: 0.08, y: -0.2 },
}
