import type * as T from "three";
import type { Contribution } from "../data/garden";
// Mutable frame state avoids React updates during movement.
export const playerPosition = { x: 0, y: 0, z: 17 };
export const worldFrame = {
  /** When set, flowers appear in time-lapse order up to this timestamp. */
  timelapseDate: null as number | null,
  timelapseActive: false,
  feedFishAt: 0,
  hoverButterfly: null as { login: string; prId: number } | null,
  nightProgress: 0,
  paintingEnterAt: 0,
};
export type ButterflyTarget = {
  object: T.Object3D;
  login: string;
  pr: Contribution;
};
export const butterflyTargets: ButterflyTarget[] = [];
