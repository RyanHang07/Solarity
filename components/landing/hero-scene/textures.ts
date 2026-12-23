import type { SceneKit } from "./kit"

/**
 * A soft radial falloff, drawn once into a canvas and reused.
 *
 * **Four stops rather than two.** A linear ramp from opaque to
 * transparent reads as a disc with a blurry edge; light falls off far
 * faster near the source than a straight line does, so the extra stops
 * near the centre are what stop it looking like a sticker.
 */
export const radialTexture = (
  { THREE, track }: SceneKit,
  inner: string,
  outer: string,
) => {
  const size = 256
  const el = document.createElement("canvas")
  el.width = size
  el.height = size
  const ctx = el.getContext("2d")
  if (ctx) {
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    )
    gradient.addColorStop(0, inner)
    gradient.addColorStop(0.18, inner)
    gradient.addColorStop(0.42, outer)
    gradient.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
  }
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  return track(texture)
}

/**
 * A bright band at a fixed fraction of the sprite's radius.
 *
 * **This is the lit limb**, and it is the detail that most sells scale.
 * A sphere lit from inside has a hard silhouette and nothing happening at
 * the edge; a real body has atmosphere there, and the eye reads a bright
 * rim as *size* more than as light. Sized so `peak` lands exactly on the
 * sun's silhouette.
 */
/**
 * The limb, as a **hue ramp** rather than one colour fading in and out.
 *
 * ## Why a single colour could not blend
 *
 * The band was one white, varying only in alpha. Additive blending means
 * low-alpha white over orange is *still* white-ish — it lifts all three
 * channels equally — so the transition from disc to rim was a jump in
 * hue no amount of softening in alpha could hide. The edge read as white
 * paint on an orange ball.
 *
 * A star does not do that. It goes **orange → yellow → white** as it
 * approaches the limb, because you are looking through progressively less
 * atmosphere at progressively hotter gas. Ramping the colour across the
 * band gives the eye the intermediate hue it was missing, and the white
 * can then be narrower *and* dimmer while reading brighter.
 *
 * Stops are `[position, r, g, b, alpha]`, interpolated in RGB across 40
 * gradient stops — enough that no band edge is visible at the sizes this
 * renders at.
 */
export const rampTexture = (
  { THREE, track }: SceneKit,
  stops: ReadonlyArray<readonly [number, number, number, number, number]>,
) => {
  const size = 512
  const el = document.createElement("canvas")
  el.width = size
  el.height = size
  const ctx = el.getContext("2d")
  if (ctx) {
    const g = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    )
    const steps = 40
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps
      let lo = stops[0]!
      let hi = stops[stops.length - 1]!
      for (let s = 0; s < stops.length - 1; s += 1) {
        if (t >= stops[s]![0] && t <= stops[s + 1]![0]) {
          lo = stops[s]!
          hi = stops[s + 1]!
          break
        }
      }
      const span = hi[0] - lo[0]
      const k = span === 0 ? 0 : (t - lo[0]) / span
      const mix = (a: number, b: number) => Math.round(a + (b - a) * k)
      const alpha = lo[4] + (hi[4] - lo[4]) * k
      g.addColorStop(
        t,
        `rgba(${mix(lo[1], hi[1])},${mix(lo[2], hi[2])},${mix(
          lo[3],
          hi[3],
        )},${alpha.toFixed(4)})`,
      )
    }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  return track(texture)
}

/**
 * The sun's surface, drawn once into an equirectangular canvas.
 *
 * ## Why this exists
 *
 * At the old scale the sun was 34px across and a flat fill was honest —
 * there was nothing to resolve. At 46% of the viewport it is the largest
 * object on the page and a single colour reads as a **hole**, not a star:
 * the eye expects detail at that size and finds none.
 *
 * ## Blobs rather than noise
 *
 * Per-pixel value noise is the obvious choice and looks like static.
 * Granulation on a real star is cells — soft-edged, varied in size,
 * clustered — which is what overlapping radial gradients give for far
 * less code and one draw.
 *
 * **Every blob is drawn three times**, at `x`, `x - width` and
 * `x + width`. A sphere's UVs wrap horizontally, so a blob near either
 * edge would otherwise be sliced in half and leave a visible seam running
 * pole to pole — the classic tell of a procedural planet.
 */
export const sunTexture = ({ THREE, track, maxAnisotropy }: SceneKit) => {
  const w = 1024
  const h = 512
  const el = document.createElement("canvas")
  el.width = w
  el.height = h
  const ctx = el.getContext("2d")
  if (!ctx) return track(new THREE.CanvasTexture(el))

  ctx.fillStyle = "#ffb162"
  ctx.fillRect(0, 0, w, h)

  const blob = (x: number, y: number, r: number, color: string) => {
    for (const wrapped of [x - w, x, x + w]) {
      const g = ctx.createRadialGradient(wrapped, y, 0, wrapped, y, r)
      g.addColorStop(0, color)
      g.addColorStop(1, "rgba(0,0,0,0)")
      ctx.fillStyle = g
      ctx.fillRect(wrapped - r, y - r, r * 2, r * 2)
    }
  }

  /**
   * **A hot equatorial band, and it is the neon move.**
   *
   * Neon light is saturated and *flat* — the tube is one brightness end
   * to end, and the drama is entirely at its edge. So the interior gets
   * one broad, soft lift toward white-yellow rather than surface detail,
   * which reads as a lamp instead of as a star photographed by a probe.
   */
  {
    /**
     * **The interior stays orange — the palette's orange — and only the
     * rim goes white.**
     *
     * The first neon pass lifted the middle to `rgba(255,236,190)`, very
     * nearly white, and the result was a bulb rather than a sun: nothing
     * left in the disc belonged to Solarity's colours. Burning Flame
     * `#FFB162` is the base, the equator lifts toward a *warm* cream that
     * is still unmistakably orange, and the poles fall to Truffle
     * `#96422C` — so both ends of the ramp are palette colours and the
     * body reads as lit rather than as blown out.
     */
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, "rgba(150,66,44,0.55)")
    g.addColorStop(0.2, "rgba(214,118,58,0.34)")
    g.addColorStop(0.44, "rgba(255,214,150,0.42)")
    g.addColorStop(0.56, "rgba(255,214,150,0.42)")
    g.addColorStop(0.8, "rgba(214,118,58,0.34)")
    g.addColorStop(1, "rgba(150,66,44,0.55)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }

  /**
   * **A trace of structure, and deliberately less than before.**
   *
   * The first version had 260 cool lanes, 340 warm granules and seven
   * hard-edged sunspots — granulation photographed off a real star. It
   * was convincing and it was wrong for this brand: realism competes with
   * a scene whose planets are flat-shaded icosahedrons and whose orbits
   * are dotted lines. Roughly a third of the marks at half the strength,
   * and no spots at all, so the surface has *life* without claiming to be
   * a photograph.
   */
  for (let i = 0; i < 90; i += 1) {
    blob(
      Math.random() * w,
      Math.random() * h,
      30 + Math.random() * 70,
      "rgba(255,120,50,0.13)",
    )
  }
  for (let i = 0; i < 150; i += 1) {
    blob(
      Math.random() * w,
      Math.random() * h,
      14 + Math.random() * 40,
      "rgba(255,244,214,0.17)",
    )
  }

  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.anisotropy = maxAnisotropy
  return track(texture)
}
