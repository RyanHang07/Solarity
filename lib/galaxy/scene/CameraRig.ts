import {
  CAMERA_AUTOFIT_PAN_THRESHOLD,
  CAMERA_AUTOFIT_ZOOM_EPSILON,
  CAMERA_FIT_MS,
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
} from "../constants";
import { CAMERA_FIT_KIND } from "../systems/planSnapshotFx";
import type { GalaxyCamera } from "../types";

/** What the rig needs from the sky it is looking at. */
export type CameraRigHost = {
  readonly reducedMotion: boolean;
  viewport(): { width: number; height: number };
  /** How far the whole cluster extends right now. Re-measured on every call. */
  measureReach(): number;
  /** Put the cluster at this scale and position. */
  place(scale: number, x: number, y: number): void;
  playFx(
    duration: number,
    update: (t: number) => void,
    finish: () => void,
    kind: string,
  ): void;
  cancelFx(kind: string): void;
};

const clampZoom = (zoom: number): number =>
  Math.min(MAX_CAMERA_ZOOM, Math.max(MIN_CAMERA_ZOOM, zoom));

/**
 * One canvas, one camera: where the viewer is, and how the cluster is fitted
 * to the frame.
 *
 * **Two scales multiply, and they answer different questions.** The *fit* is
 * the scene's: whatever makes every system visible at zoom 1. The *zoom* is the
 * viewer's. Keeping them apart is what lets a goal being added reframe the sky
 * without throwing away where somebody had moved to.
 *
 * It knows nothing about systems. `Galaxy` measures the cluster and says what
 * to frame; this decides how the camera gets there.
 */
export class CameraRig {
  private camera: GalaxyCamera = { panX: 0, panY: 0, zoom: 1 };
  private interacting = false;
  /** The fit being drawn, which trails the settled one during a refit. */
  private fitScale = 1;
  /** The cluster's reach when the fit last settled. */
  private settledReach = 160;
  /** The member the camera is framing, or `null` for the whole Circle. */
  private focusedId: string | null = null;

  constructor(private readonly host: CameraRigHost) {}

  // ── the fit ───────────────────────────────────────────────────────────────

  apply(): void {
    const { width, height } = this.host.viewport();
    this.host.place(
      this.clusterScale(),
      width / 2 + this.camera.panX,
      height / 2 + this.camera.panY,
    );
  }

  /** Cluster units to screen pixels, fit and zoom together. */
  clusterScale(): number {
    return this.fitScale * this.camera.zoom;
  }

  getSettledReach(): number {
    return this.settledReach;
  }

  private shouldAutoFit(): boolean {
    if (this.interacting) {
      return false;
    }
    return (
      Math.abs(this.camera.panX) < CAMERA_AUTOFIT_PAN_THRESHOLD &&
      Math.abs(this.camera.panY) < CAMERA_AUTOFIT_PAN_THRESHOLD &&
      Math.abs(this.camera.zoom - 1) < CAMERA_AUTOFIT_ZOOM_EPSILON
    );
  }

  private fitScaleForReach(reach: number): number {
    const { width, height } = this.host.viewport();
    const span = Math.min(width, height);
    return Math.min(1, (span * 0.44) / Math.max(reach, 1));
  }

  /**
   * Take the cluster's current reach as settled and fit to it.
   *
   * With `animating`, only the reach is recorded: a refit is about to move the
   * drawn fit there itself. Returns whether the fit was applied.
   */
  settle(animating: boolean): boolean {
    this.settledReach = this.host.measureReach();
    if (animating && !this.host.reducedMotion) {
      return false;
    }
    this.fitScale = this.fitScaleForReach(this.settledReach);
    this.apply();
    return true;
  }

  /**
   * A refit is starting. Capture the fit this animation interpolates from, and
   * hand back the stepper to call each frame.
   */
  beginReachAnimation(): (t: number) => void {
    this.host.cancelFx(CAMERA_FIT_KIND);
    const fitStart = this.fitScale;
    const autoFit = this.shouldAutoFit();
    return (t: number) => {
      // Re-measured each frame: with several systems, one of them animating
      // changes the cluster's extent as it goes.
      const fitTo = this.fitScaleForReach(this.host.measureReach());
      if (autoFit) {
        this.fitScale = fitStart + (fitTo - fitStart) * t;
      }
      this.apply();
    };
  }

  endReachAnimation(): void {
    this.settledReach = this.host.measureReach();
    this.followFit(this.settledReach);
  }

  /**
   * The viewport changed size.
   *
   * The drawn fit follows only while the camera is still where the scene put
   * it, so a resize never yanks back somebody who has panned or zoomed.
   */
  viewportChanged(): void {
    this.followFit(this.host.measureReach());
  }

  private followFit(reach: number): void {
    if (this.shouldAutoFit()) {
      this.fitScale = this.fitScaleForReach(reach);
    }
    this.apply();
  }

  // ── the viewer's hand ─────────────────────────────────────────────────────

  getCamera(): GalaxyCamera {
    return { ...this.camera };
  }

  panBy(dx: number, dy: number): void {
    this.host.cancelFx(CAMERA_FIT_KIND);
    this.camera.panX += dx;
    this.camera.panY += dy;
    this.apply();
  }

  zoomBy(factor: number): void {
    this.host.cancelFx(CAMERA_FIT_KIND);
    this.camera.zoom = clampZoom(this.camera.zoom * factor);
    this.apply();
  }

  /**
   * Back to the framing the sky opened with.
   *
   * **It clears the focused system too, and that is not tidiness.** Focus is a
   * camera state that the *caller* also reads: `mountGalaxy` toggles on
   * `getFocusedSystem() === systemId`, so a reset that moved the camera home
   * while still reporting a focused member left the next tap on that member's
   * sun asking to pull *back out* — from a view that was already out. The
   * member you tapped would do nothing, and only that member.
   */
  reset(): void {
    this.host.cancelFx(CAMERA_FIT_KIND);
    this.focusedId = null;
    this.camera = { panX: 0, panY: 0, zoom: 1 };
    this.apply();
  }

  setInteracting(active: boolean): void {
    this.interacting = active;
    if (active) {
      this.host.cancelFx(CAMERA_FIT_KIND);
    }
  }

  // ── focus ─────────────────────────────────────────────────────────────────

  getFocused(): string | null {
    return this.focusedId;
  }

  /** Fly to one system, or with `null` back out to the whole cluster. */
  focus(
    target: { id: string; slot: { x: number; y: number }; reach: number } | null,
  ): void {
    this.focusedId = target ? target.id : null;

    const to = target
      ? this.cameraFor(target.slot, target.reach)
      : { panX: 0, panY: 0, zoom: 1 };
    const from = { ...this.camera };

    this.host.cancelFx(CAMERA_FIT_KIND);
    this.host.playFx(
      CAMERA_FIT_MS,
      (t) => {
        this.camera = {
          panX: from.panX + (to.panX - from.panX) * t,
          panY: from.panY + (to.panY - from.panY) * t,
          zoom: from.zoom + (to.zoom - from.zoom) * t,
        };
        this.apply();
      },
      () => {
        this.camera = { ...to };
        this.apply();
      },
      CAMERA_FIT_KIND,
    );
  }

  /**
   * The camera that frames one system.
   *
   * Zoom is chosen so the system's own drawn reach fills the same fraction of the
   * viewport a solo galaxy does, then clamped — **so focusing a member of a
   * ten-person Circle lands on roughly the picture they would see alone**,
   * which is the whole point of going there.
   */
  private cameraFor(
    slot: { x: number; y: number },
    reach: number,
  ): GalaxyCamera {
    const { width, height } = this.host.viewport();
    const span = Math.min(width, height);
    const zoom = clampZoom(
      (span * 0.44) / (Math.max(1, reach) * this.fitScale),
    );

    // The slot is in cluster space, so it scales with the fit and the zoom
    // before it becomes a pan in screen pixels.
    const scale = this.fitScale * zoom;
    return {
      panX: -slot.x * scale,
      panY: -slot.y * scale,
      zoom,
    };
  }
}
