import type { Group, Scene } from "three"

import { PALETTE, type SceneConfig } from "./config"
import type { SceneKit } from "./kit"
import { radialTexture, rampTexture, sunTexture } from "./textures"

/** The sun, its glow, its light and its corona. Returns the group that spins. */
export const buildSun = (
  kit: SceneKit,
  scene: SceneConfig,
  world: Scene,
  system: Group,
): Group => {
  const { THREE, track } = kit

  const sun = new THREE.Group()
  system.add(sun)

  /**
   * **A sphere rather than an icosahedron, and only because of the map.**
   * An icosahedron's UVs are per-face and seam badly; equirectangular
   * texturing needs the spherical parameterisation. 64 × 48 segments is
   * about 3,000 triangles for the single largest object on the page —
   * nothing, and it holds a silhouette at 46% of the viewport where a
   * low-poly ball would show facets on the limb.
   *
   * **The core is unlit, and that is correct rather than lazy.** It is the
   * light source: a lit material would shade it by its own lamp, which is
   * the one body in the scene that should carry its own brightness.
   */
  const coreGeo = track(new THREE.SphereGeometry(scene.sunRadius, 64, 48))
  const coreMat = track(
    new THREE.MeshBasicMaterial({ map: sunTexture(kit) }),
  )
  sun.add(new THREE.Mesh(coreGeo, coreMat))

  /**
   * Luminescence, in three layers rather than one — and this is the part
   * that stands in for a bloom pass.
   *
   * A single wide gradient reads as fog. Real overexposure has a hard,
   * intense core that falls off almost immediately, *then* a wide faint
   * skirt — two different curves, which is exactly what a bloom shader
   * produces by blurring at two mip levels. Three additive sprites
   * approximate it for the cost of three quads:
   *
   * | Layer | Reaches | Does |
   * |---|---|---|
   * | rim | 1.2× radius | a bright band exactly on the silhouette |
   * | inner | 0.8× glow | the intense near-halo that reads as heat |
   * | outer | 1.3× glow | the wide skirt that lights the whole corner |
   *
   * All three are `depthTest: false`: this is light in the air between the
   * camera and the sun, so a ring passing in front must not clip it.
   */
  {
    /**
     * **The ramp's positions are fractions of the sprite's half-extent,
     * and the 2 is why they land where they do.**
     *
     * A sprite's `scale` is its *full* width in world units, so a sprite of
     * `sunRadius × rimScale` reaches `sunRadius × rimScale / 2` from its
     * centre. To put a stop on a sphere of radius `sunRadius`:
     *
     *     position = sunRadius ÷ (sunRadius × rimScale ÷ 2) = 2 ÷ rimScale
     *
     * At `rimScale: 2.4` that is **0.833**, which is why the white stop in
     * the ramp sits at 0.842 — just outside the silhouette, where a limb
     * actually is.
     *
     * An earlier version used `1 / rimScale` and would have put the bright
     * band at half the sun's radius: a glowing ring *inside* the disc,
     * reading as a bullseye rather than a limb. Caught by doing the
     * division rather than by looking, which is the only way to catch a
     * factor of two that still produces a plausible picture.
     */
    const rimScale = 2.4
    const rimMat = track(
      new THREE.SpriteMaterial({
        /**
         * **Orange → yellow → white → yellow → orange**, centred on the
         * silhouette at 0.833 of the sprite's half-extent.
         *
         * The white is now 0.55 alpha rather than 0.92 and only 0.02 wide,
         * with warm yellow either side of it and Burning Flame beyond that
         * fading to nothing. Less white, spread over more distance, reading
         * brighter — because the eye judges an edge by the *gradient* it
         * sits in, not by the peak value.
         */
        map: rampTexture(kit, [
          [0.0, 255, 177, 98, 0],
          [0.66, 255, 177, 98, 0],
          [0.74, 255, 186, 104, 0.14],
          [0.79, 255, 208, 132, 0.32],
          [0.823, 255, 236, 190, 0.5],
          [0.842, 255, 250, 232, 0.55],
          [0.876, 255, 214, 146, 0.3],
          [0.925, 255, 177, 98, 0.12],
          [1.0, 255, 150, 70, 0],
        ]),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
    )
    const rim = new THREE.Sprite(rimMat)
    const rs = scene.sunRadius * rimScale
    rim.scale.set(rs, rs, 1)
    system.add(rim)

    const halo = (scale: number, inner: string, outer: string) => {
      const mat = track(
        new THREE.SpriteMaterial({
          map: radialTexture(kit, inner, outer),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
        }),
      )
      const sprite = new THREE.Sprite(mat)
      const s = scene.sunRadius * scale
      sprite.scale.set(s, s, 1)
      // On the group rather than on `sun`, so the drag rotation cannot
      // rotate a billboard — which produces a visible shimmer.
      system.add(sprite)
    }

    // Saturated rather than warm-grey: a neon halo keeps its hue all the
    // way out, which is exactly what a photographic bloom does not do.
    halo(
      scene.sunGlowScale * 0.62,
      "rgba(255,196,120,0.62)",
      "rgba(255,150,70,0.36)",
    )
    halo(
      scene.sunGlowScale,
      "rgba(255,150,70,0.34)",
      "rgba(150,66,44,0.18)",
    )
  }

  /**
   * The light every planet is lit by.
   *
   * At the origin, inside the core, so a planet's terminator always points
   * at the sun no matter how the system is dragged.
   */
  const light = new THREE.PointLight(
    PALETTE.flame,
    scene.light.intensity,
    scene.light.distance,
    scene.light.decay,
  )
  system.add(light)

  /**
   * **A trace of fill, and it is 0.055.** With one lamp the night side of
   * every planet is pure black, which reads as a hole cut in the sky rather
   * than as a sphere. Just enough ambient to recover the silhouette.
   */
  world.add(new THREE.AmbientLight(PALETTE.palladian, 0.055))

  // Corona: loose particles in a shell around the core.
  {
    const positions = new Float32Array(scene.coronaCount * 3)
    for (let i = 0; i < scene.coronaCount; i += 1) {
      const r =
        scene.sunRadius * 1.2 +
        Math.random() * (scene.coronaSpread - scene.sunRadius * 1.2)
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.55
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const geo = track(new THREE.BufferGeometry())
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    const mat = track(
      new THREE.PointsMaterial({
        color: PALETTE.flame,
        size: 0.05,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    )
    sun.add(new THREE.Points(geo, mat))
  }

  return sun
}
