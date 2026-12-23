/** The Three.js module, passed in rather than imported so it stays lazy. */
export type Three = typeof import("three")

/** Registers something to be disposed with the scene, and hands it back. */
export type Track = <T extends { dispose: () => void }>(item: T) => T

/** What every builder in this folder needs. */
export type SceneKit = {
  THREE: Three
  track: Track
  maxAnisotropy: number
}
