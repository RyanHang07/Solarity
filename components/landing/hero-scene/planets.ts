import type { Group, Mesh } from "three"

import type { SceneConfig } from "./config"
import type { SceneKit } from "./kit"
import { radialTexture } from "./textures"

export type Orbiter = {
  planet: Group
  /** Body mesh only — halo sprites must not inflate the hit area. */
  body: Mesh
  radius: number
  speed: number
  angle: number
  goal: string
}

/** One dotted orbit and one planet per ring. */
export const buildPlanets = (
  kit: SceneKit,
  scene: SceneConfig,
  system: Group,
): Orbiter[] => {
  const { THREE, track } = kit
  const orbiters: Orbiter[] = []

  for (const ring of scene.rings) {
    const pivot = new THREE.Group()
    pivot.rotation.x = Math.PI / 2 + ring.tilt
    system.add(pivot)

    // Orbit path drawn as dots — reads better than a 1px line,
    // since WebGL ignores linewidth.
    const positions = new Float32Array(ring.dots * 3)
    for (let i = 0; i < ring.dots; i += 1) {
      const angle = (i / ring.dots) * Math.PI * 2
      positions[i * 3] = Math.cos(angle) * ring.radius
      positions[i * 3 + 1] = Math.sin(angle) * ring.radius
      positions[i * 3 + 2] = 0
    }
    const pathGeo = track(new THREE.BufferGeometry())
    pathGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    )
    const pathMat = track(
      new THREE.PointsMaterial({
        color: ring.color,
        size: ring.dotSize,
        transparent: true,
        opacity: ring.opacity,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    )
    pivot.add(new THREE.Points(pathGeo, pathMat))

    /**
     * The planet itself.
     *
     * **`MeshStandardMaterial`, so the sun actually shades it.** A low
     * roughness would give a specular hotspot that reads as plastic; near
     * 1 with a little metalness is closer to rock catching one light.
     */
    const planet = new THREE.Group()
    const bodyGeo = track(
      new THREE.IcosahedronGeometry(ring.planetRadius, 4),
    )
    const bodyMat = track(
      new THREE.MeshStandardMaterial({
        color: ring.planetColor,
        roughness: 0.82,
        metalness: 0.06,
        /**
         * **Only the checked-in ones emit.** This is the product rule
         * drawn rather than described: a lit planet is a goal you closed
         * today, so it carries its own light and the others only borrow
         * the sun's.
         */
        emissive: ring.lit ? ring.planetColor : 0x000000,
        emissiveIntensity: ring.lit ? 0.42 : 0,
      }),
    )
    const body = new THREE.Mesh(bodyGeo, bodyMat)
    body.userData.goal = ring.goal
    planet.add(body)

    if (ring.lit) {
      const haloMat = track(
        new THREE.SpriteMaterial({
          map: radialTexture(kit, 
            "rgba(255,177,98,0.55)",
            "rgba(255,177,98,0.12)",
          ),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
      const halo = new THREE.Sprite(haloMat)
      const s = ring.planetRadius * 7
      halo.scale.set(s, s, 1)
      planet.add(halo)
    }

    pivot.add(planet)

    orbiters.push({
      planet,
      body,
      radius: ring.radius,
      speed: ring.speed,
      angle: ring.phase,
      goal: ring.goal,
    })
  }

  return orbiters
}
