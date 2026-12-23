import { ORBIT_REFIT_MS } from "../constants";
import { OrbitRefitCoordinator } from "../systems/orbitRefitCoordinator";
import {
  effectiveOrbitRadius,
  flattenFromTilt,
  lerpOrbitRadii,
  poseOrbits,
  snapOrbitRadii,
  type OrbitBody,
} from "../systems/OrbitSystem";
import type { SystemHost } from "./SolarSystem";

/** The system whose orbits are being resized. */
type RefitSystem = {
  /** Read every time, never copied: planets come and go mid-animation. */
  bodies(): OrbitBody[];
  paintRings(flatten: number): void;
};

/**
 * Moves one system's orbits to new radii when its goals change.
 *
 * `OrbitRefitCoordinator` decides *when* — a refit waits for any bursting
 * planet to finish. This does the moving: the bodies, their rings and the
 * system's reach together, stepping the sky's fit along with them.
 */
export class OrbitRefit {
  private readonly coordinator = new OrbitRefitCoordinator();

  /** Where the outermost orbit is, and where it is being drawn mid-refit. */
  private targetReach = 160;
  private displayReach = 160;

  constructor(
    private readonly host: SystemHost,
    private readonly system: RefitSystem,
    private readonly fxKind: string,
  ) {}

  getTargetReach(): number {
    return this.targetReach;
  }

  getDisplayReach(): number {
    return this.displayReach;
  }

  /** Set the reach outright, for a system that has just been built. */
  setReach(reach: number): void {
    this.targetReach = reach;
    this.displayReach = reach;
  }

  clear(): void {
    this.coordinator.clear();
  }

  /** A planet's burst ended, which may be what a pending refit waited for. */
  burstFinished(planetId: string): void {
    this.coordinator.burstFinished(planetId);
    this.maybeStartPending();
  }

  schedule(
    targets: ReadonlyMap<string, number>,
    burstIds: readonly string[],
    nextReach: number,
  ): void {
    this.snapInFlight();
    const schedule = this.coordinator.schedule(
      targets,
      burstIds,
      this.displayReach,
      nextReach,
      (planetId) => {
        const body = this.system.bodies().find((item) => item.id === planetId);
        return body ? effectiveOrbitRadius(body) : undefined;
      },
    );
    this.targetReach = nextReach;
    if (schedule === "immediate") {
      this.start();
    }
  }

  snapTo(
    targets: ReadonlyMap<string, number>,
    nextReach: number,
  ): void {
    this.coordinator.clear();
    for (const body of this.system.bodies()) {
      const nextRadius = targets.get(body.id);
      if (nextRadius !== undefined) {
        body.orbitRadius = nextRadius;
      }
    }
    snapOrbitRadii(this.system.bodies(), targets);
    this.targetReach = nextReach;
    this.system.paintRings(flattenFromTilt(this.host.view.tilt));
  }

  isWaitingForBurst(): boolean {
    return this.coordinator.isWaitingForBurst();
  }

  private snapInFlight(): void {
    if (!this.host.hasFx(this.fxKind)) {
      return;
    }
    this.host.cancelFx(this.fxKind);
    const targets = this.coordinator.toById();
    if (targets.size > 0) {
      snapOrbitRadii(this.system.bodies(), targets);
    } else {
      snapOrbitRadii(this.system.bodies());
    }
    this.system.paintRings(flattenFromTilt(this.host.view.tilt));
  }

  maybeStartPending(): void {
    if (this.host.hasFx(this.fxKind)) {
      return;
    }
    if (!this.coordinator.shouldStartRefit() || this.host.hasActiveBurstFx()) {
      return;
    }
    this.start();
  }

  private start(): void {
    if (this.host.hasFx(this.fxKind)) {
      return;
    }

    const fromRadii = this.coordinator.fromById();
    const toRadii = this.coordinator.toById();
    if (fromRadii.size === 0 || toRadii.size === 0) {
      return;
    }

    this.targetReach = this.coordinator.reachTo();

    if (this.host.reducedMotion) {
      snapOrbitRadii(this.system.bodies(), toRadii);
      this.displayReach = this.targetReach;
      this.host.reachSettled();
      poseOrbits(this.system.bodies(), this.host.view);
      this.system.paintRings(flattenFromTilt(this.host.view.tilt));
      this.coordinator.complete();
      return;
    }

    this.host.cancelFx(this.fxKind);

    const flatten = flattenFromTilt(this.host.view.tilt);
    const stepFit = this.host.beginReachAnimation();
    const refitFromReach = this.coordinator.reachFrom();
    const refitToReach = this.coordinator.reachTo();

    const stepRefit = (t: number): void => {
      lerpOrbitRadii(this.system.bodies(), fromRadii, t, toRadii);
      this.displayReach = refitFromReach + (refitToReach - refitFromReach) * t;
      this.system.paintRings(flatten);
      poseOrbits(this.system.bodies(), this.host.view);
      stepFit(t);
    };

    stepRefit(0);

    this.host.playFx(
      ORBIT_REFIT_MS,
      stepRefit,
      () => {
        snapOrbitRadii(this.system.bodies(), toRadii);
        this.displayReach = this.targetReach;
        this.coordinator.complete();
        this.host.endReachAnimation();
        this.system.paintRings(flatten);
        poseOrbits(this.system.bodies(), this.host.view);
      },
      this.fxKind,
    );
  }
}
