import type { Scene } from "three"

import { PALETTE, type SceneConfig } from "./config"
import type { SceneKit } from "./kit"

/** The achievement stars: permanent progress, behind everything else. */
export const buildStars = (
  { THREE, track }: SceneKit,
  scene: SceneConfig,
  world: Scene,
) => {
  const positions = new Float32Array(scene.starCount * 3)
  for (let i = 0; i < scene.starCount; i += 1) {
    const r =
      scene.starInner +
      Math.random() * (scene.starOuter - scene.starInner)
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = r * Math.cos(phi)
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
  }
  const geo = track(new THREE.BufferGeometry())
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  const mat = track(
    new THREE.PointsMaterial({
      color: PALETTE.palladian,
      size: scene.starSize,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  )
  /**
   * **In the world, not in the system.** Stars do not rotate with the
   * drag, so dragging produces parallax between them and the rings —
   * which is most of what sells the depth, and it costs nothing.
   */
  world.add(new THREE.Points(geo, mat))
}
