import { create } from "zustand";
import { sample, type Snapshot, type Contribution, flowerPositionMap, terrain } from "../data/garden";
import { buildTimeline, latestMerged, type TimelineRange } from "../data/timeline";
import { playBloom, playWater, playChime, playPetals } from "./audio";
import { worldFrame } from "./worldState";
export type Mode =
  | "landing"
  | "exploring"
  | "memory"
  | "journal"
  | "paused"
  | "photo"
  | "bloom"
  | "review"
  | "timelapse";
export type ReviewerChoice = { login: string; pr: Contribution };
function pref(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
export type TimelapseConfig = {
  range: TimelineRange;
  start: number;
  end: number;
  startedAt: number;
};
type GameState = {
  mode: Mode;
  snapshot: Snapshot;
  selected: Contribution | null;
  near: Contribution | null;
  nearFish: boolean;
  nearPetal: number | null;
  bloom: Contribution | null;
  bloomReplay: boolean;
  muted: boolean;
  volume: number;
  reduced: boolean;
  quality: "high" | "low";
  night: boolean;
  painting: boolean;
  worldReady: boolean;
  discovered: number[];
  petals: number[];
  selectedReviewer: ReviewerChoice | null;
  reviews: Record<number, string[]>;
  timelapse: TimelapseConfig | null;
  timelapseDate: number | null;
  cameraFocus: { x: number; y: number; z: number } | null;
  set: (v: Partial<GameState>) => void;
};
export const useGame = create<GameState>((set) => ({
  mode: "landing",
  snapshot: sample,
  selected: null,
  near: null,
  nearFish: false,
  nearPetal: null,
  bloom: null,
  bloomReplay: false,
  muted: pref("mg-muted", "true") === "true",
  volume: Number(pref("mg-volume", ".3")),
  reduced:
    pref(
      "mg-reduced",
      String(matchMedia("(prefers-reduced-motion: reduce)").matches),
    ) === "true",
  quality: pref("mg-quality", "high") as "high" | "low",
  night: pref("mg-night", "false") === "true",
  painting: pref("mg-painting", "true") === "true",
  worldReady: false,
  discovered: [],
  petals: [],
  selectedReviewer: null,
  reviews: {},
  timelapse: null,
  timelapseDate: null,
  cameraFocus: null,
  set,
}));
useGame.subscribe((s, prev) => {
  try {
    localStorage.setItem("mg-muted", String(s.muted));
    localStorage.setItem("mg-volume", String(s.volume));
    localStorage.setItem("mg-reduced", String(s.reduced));
    localStorage.setItem("mg-quality", s.quality);
    localStorage.setItem("mg-night", String(s.night));
    localStorage.setItem("mg-painting", String(s.painting));
  } catch {}
  if (s.reduced !== prev.reduced) {
    document.documentElement.classList.toggle("reduced-motion", s.reduced);
  }
  if (s.night !== prev.night) {
    document.documentElement.classList.toggle("night", s.night);
  }
});
try {
  document.documentElement.classList.toggle("night", useGame.getState().night);
  document.documentElement.classList.toggle("reduced-motion", useGame.getState().reduced);
} catch {}
export function chime() {
  const s = useGame.getState();
  if (s.muted) return;
  playChime(s.volume);
}
export function openMemory(p: Contribution) {
  const s = useGame.getState();
  s.set({
    mode: "memory",
    selected: p,
    discovered: [...new Set([...s.discovered, p.id])],
  });
  try {
    localStorage.setItem(
      "mg-discovered-" + s.snapshot.profile.login,
      JSON.stringify(useGame.getState().discovered),
    );
  } catch {}
  playBloom(s.volume);
}
export function interactFish() {
  const s = useGame.getState();
  worldFrame.feedFishAt = performance.now();
  if (s.muted) return;
  playWater(s.volume);
}
export function collectPetal(index: number) {
  const s = useGame.getState();
  if (s.petals.includes(index)) return;
  s.set({ petals: [...s.petals, index], nearPetal: null });
  if (s.muted) return;
  playPetals(s.volume);
}
let reviewerReturnMode: Mode = "exploring";
export function setSelectedReviewer(choice: ReviewerChoice | null) {
  const s = useGame.getState();
  worldFrame.hoverButterfly = null;
  if (choice) reviewerReturnMode = s.mode === "photo" ? "photo" : "exploring";
  s.set({
    selectedReviewer: choice,
    mode: choice ? "review" : reviewerReturnMode,
  });
  if (choice && !s.muted) playChime(s.volume * 0.6);
}
export function cacheReviews(id: number, reviewers: string[]) {
  const s = useGame.getState();
  if (s.reviews[id] && s.reviews[id].length === reviewers.length && s.reviews[id].every((v, i) => v === reviewers[i])) return;
  s.set({ reviews: { ...s.reviews, [id]: reviewers } });
}
export function startTimelapse(range: TimelineRange) {
  const s = useGame.getState();
  const plan = buildTimeline(s.snapshot.contributions, range);
  const startedAt = performance.now();
  worldFrame.timelapseActive = true;
  worldFrame.timelapseDate = plan.start;
  s.set({
    mode: "timelapse",
    timelapse: { range, start: plan.start, end: plan.end, startedAt },
    timelapseDate: plan.start,
    selectedReviewer: null,
    near: null,
    nearFish: false,
    nearPetal: null,
    cameraFocus: null,
    bloom: null,
  });
}
export function finishTimelapse() {
  const s = useGame.getState();
  if (s.mode !== "timelapse" && !s.timelapse) return;
  const prs = s.snapshot.contributions;
  const latest = latestMerged(prs);
  let focus: { x: number; y: number; z: number } | null = null;
  if (latest) {
    const pos = flowerPositionMap(prs).get(latest.id);
    if (pos)
      focus = {
        x: pos[0],
        y: terrain(pos[0], pos[2]) + 1.15,
        z: pos[2],
      };
  }
  worldFrame.timelapseActive = false;
  worldFrame.timelapseDate = null;
  s.set({
    mode: "exploring",
    timelapse: null,
    timelapseDate: null,
    cameraFocus: focus,
    near: null,
  });
}
