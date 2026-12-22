export type Contribution = {
  id: number;
  title: string;
  repository: string;
  url: string;
  status: "merged" | "open" | "closed" | "draft";
  date: string;
  createdAt?: string;
  closedAt?: string | null;
  mergedAt?: string | null;
  updated?: string;
  description: string;
  author?: string;
  reviewers?: string[];
};
export type Profile = { login: string; avatar_url?: string; name?: string };
export type Snapshot = {
  profile: Profile;
  contributions: Contribution[];
  total: number;
  sample?: boolean;
  partial?: boolean;
  notice?: string;
};
const sampleDates = [
  ["2026-01-12", "2026-01-19", null],
  ["2026-02-03", "2026-02-10", null],
  ["2026-03-15", "2026-03-22", null],
  ["2026-04-02", null, null],
  ["2026-05-09", "2026-05-16", null],
  ["2026-06-21", "2026-06-30", null],
  ["2026-07-04", "2026-07-11", null],
  ["2026-08-18", null, "2026-08-25"],
  ["2026-09-06", "2026-09-13", null],
  ["2026-10-11", "2026-10-18", null],
  ["2026-11-20", "2026-11-27", null],
  ["2026-12-14", null, null],
];
export const sample: Snapshot = {
  profile: { login: "wanderer", name: "The wandering gardener" },
  total: 12,
  sample: true,
  contributions: Array.from({ length: 12 }, (_, i) => {
    const [created, merged, closed] = sampleDates[i];
    const status = i === 11 ? "draft" : i % 5 === 0 ? "open" : i % 7 === 0 ? "closed" : "merged";
    return {
      id: i + 1,
      title: [
        "A warmer welcome for new contributors",
        "Making the little things more reliable",
        "A guide for the next person",
        "Opening a new path",
        "Better tools for everyone",
        "Small fixes, lasting care",
      ][i % 6],
      repository: [
        "community/garden",
        "open-source/fieldnotes",
        "collective/little-things",
      ][i % 3],
      url: "",
      status,
      date: (merged || closed || created) as string,
      createdAt: created as string,
      mergedAt: merged,
      closedAt: closed,
      updated: (merged || closed || created) as string,
      description:
        "An illustrative memory from the sample garden. Connect a public GitHub profile to discover your own contributions.",
    };
  }),
};
export function hash(s: string) {
  let n = 2166136261;
  for (let i = 0; i < s.length; i++)
    n = Math.imul(n ^ s.charCodeAt(i), 16777619);
  return n >>> 0;
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function newlyMerged(old: Contribution[], next: Contribution[]) {
  const states = new Map(old.map((p) => [p.id, p.status]));
  return next.filter(
    (p) =>
      p.status === "merged" &&
      (states.get(p.id) === "open" || states.get(p.id) === "draft"),
  );
}
export const flowerNames = [
  "Sunlit iris",
  "Meadow rose",
  "Wild indigo",
  "Golden cosmos",
  "Quiet lavender",
];
export function flowerName(p: Contribution) {
  return flowerNames[hash(p.repository) % flowerNames.length];
}
const POND_A = 8.4;
const POND_B = 5.6;
export function pondRadius(x: number, z: number) {
  return Math.sqrt((x * x) / POND_A ** 2 + (z * z) / POND_B ** 2);
}
function smoothstep(v: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function terrain(x: number, z: number) {
  const r = pondRadius(x, z);
  const d = Math.hypot(x, z);
  const land =
    0.14 * Math.sin(x * 0.19) * Math.cos(z * 0.17) +
    smoothstep(d, 34, 96) *
      (1.9 * Math.sin(x * 0.055) + 1.3 * Math.cos(z * 0.05) + 1.2 * Math.sin((x + z) * 0.03));
  if (r < 1) return -1.55 + 1.35 * r * r; // carved pond bed, rim stays below water
  if (r < 1.2) {
    const t = (r - 1) / 0.2;
    const s = t * t * (3 - 2 * t);
    return -0.2 * (1 - s) + land * s;
  }
  return land;
}
// Analytic collision surfaces keep the garden lightweight on every device.
export function ground(x: number, z: number) {
  return Math.abs(x) < 1.65 && Math.abs(z) < 7
    ? 0.28 + 1.25 * Math.cos(((z / 7) * Math.PI) / 2)
    : terrain(x, z);
}
export function canWalk(x: number, z: number, boundary = 35) {
  return (
    x * x + z * z < boundary * boundary &&
    (pondRadius(x, z) > 1 || Math.abs(x) < 1.48)
  );
}
export const petalSpots: [number, number][] = [
  [0, 12],
  [1, 8],
  [0, -9],
  [-3, -14],
  [2, 22],
  [-19, 10],
  [17, -3],
  [0, -21],
];
export const baseTrees: [number, number, number][] = [
  [-14, -9, 1.2],
  [13, -12, 1.25],
  [-18, 4, 1.4],
  [20, 4, 1.1],
  [-12, 17, 0.85],
  [14, 19, 1.2],
  [-23, -17, 1.7],
  [23, -19, 1.5],
  [-25, 17, 1.6],
  [25, 20, 1.5],
  [-4, -22, 1.25],
  [6, -25, 1.4],
  [-19, 24, 1.1],
];
function onPath(x: number, z: number) {
  return Math.abs(z) > 6 && Math.abs(x - 3 * Math.sin(z * 0.12)) < 2.9;
}
function nearBridge(x: number, z: number) {
  return Math.abs(x) < 2.7 && Math.abs(z) < 8.8;
}
export function worldRadius(count: number) {
  return Math.min(112, Math.max(35, 34 + Math.sqrt(Math.max(0, count)) * 0.95));
}
class SpatialHash {
  cell: number;
  map = new Map<string, [number, number][]>();
  constructor(cell: number) {
    this.cell = cell;
  }
  key(cx: number, cz: number) {
    return cx + ":" + cz;
  }
  add(x: number, z: number) {
    const k = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    let list = this.map.get(k);
    if (!list) {
      list = [];
      this.map.set(k, list);
    }
    list.push([x, z]);
  }
  isFree(x: number, z: number, minDist: number) {
    const span = Math.max(1, Math.ceil(minDist / this.cell));
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let ix = cx - span; ix <= cx + span; ix++) {
      for (let iz = cz - span; iz <= cz + span; iz++) {
        const list = this.map.get(this.key(ix, iz));
        if (!list) continue;
        for (const [px, pz] of list) {
          if (Math.hypot(x - px, z - pz) < minDist) return false;
        }
      }
    }
    return true;
  }
}
export type WorldLayout = {
  boundary: number;
  flowers: Map<number, [number, number, number]>;
  repoCenters: Map<string, [number, number, number]>;
  trees: [number, number, number][];
  bushes: [number, number, number][];
  rocks: [number, number, number][];
};
export type SceneryLayout = {
  trees: [number, number, number][];
  bushes: [number, number, number][];
  rocks: [number, number, number][];
  boundary: number;
};
const FLOWER_GAP = 1.55;
const layoutCache = new Map<string, WorldLayout>();
function spotOnLand(x: number, z: number, boundary: number, margin = 1.5) {
  if (Math.hypot(x, z) > boundary - margin) return false;
  if (pondRadius(x, z) < 1.3) return false;
  if (onPath(x, z) || nearBridge(x, z)) return false;
  if (Math.hypot(x, z - 17) < 3) return false;
  if (baseTrees.some(([tx, tz, ts]) => Math.hypot(x - tx, z - tz) < ts * 0.75 + 0.95)) return false;
  if (petalSpots.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.2)) return false;
  return true;
}
/**
 * Organic world layout:
 * - Every repository gets a garden territory with a name board.
 * - Each PR of that repository is planted in a random spot near its board.
 * - Neighbouring flowers keep a clickable gap of at least FLOWER_GAP.
 * - More repositories and more PRs grow more boards, plants, trees and shrubs.
 * Processing order is stable (first PR id), so new PRs extend the beds without
 * moving existing flowers.
 */
export function worldLayout(prs: Contribution[]): WorldLayout {
  const key = prs.map((p) => p.id + ":" + p.repository).join("|");
  const cached = layoutCache.get(key);
  if (cached) return cached;
  const count = prs.length;
  const boundary = worldRadius(count);
  const sorted = [...prs].sort((a, b) => a.id - b.id);
  const groups = new Map<string, Contribution[]>();
  for (const p of sorted) {
    const repo = p.repository || "your-garden";
    let list = groups.get(repo);
    if (!list) {
      list = [];
      groups.set(repo, list);
    }
    list.push(p);
  }
  // 1. Repository territories (board positions), random but stable.
  const repoCenters = new Map<string, [number, number, number]>();
  const centers: [number, number][] = [];
  const maxCenter = Math.max(17, Math.min(boundary * 0.72, 56));
  for (const repo of groups.keys()) {
    let placed: [number, number] | null = null;
    for (let attempt = 0; attempt < 220 && !placed; attempt++) {
      const rng = random(hash(`repo-center:${repo}:${attempt}`));
      const angle = rng() * Math.PI * 2;
      const rad = 13.5 + Math.pow(rng(), 0.62) * (maxCenter - 13.5);
      const x = Math.cos(angle) * rad, z = Math.sin(angle) * rad;
      if (!spotOnLand(x, z, boundary, 4)) continue;
      if (Math.hypot(x, z - 17) < 5) continue;
      if (baseTrees.some(([tx, tz, ts]) => Math.hypot(x - tx, z - tz) < ts * 0.85 + 2.0)) continue;
      if (centers.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 8.4)) continue;
      placed = [x, z];
    }
    if (!placed) {
      const a = (hash("fallback-center:" + repo) / 4294967296) * Math.PI * 2;
      const rad = Math.min(boundary - 6, maxCenter);
      placed = [Math.cos(a) * rad, Math.sin(a) * rad];
    }
    repoCenters.set(repo, [placed[0], 0, placed[1]]);
    centers.push(placed);
  }
  // 2. One randomly scattered flower per PR, grouped around its repo board.
  const flowers = new Map<number, [number, number, number]>();
  const occupied = new SpatialHash(1.6);
  for (const [repo, list] of groups) {
    const [cx, , cz] = repoCenters.get(repo)!;
    list.forEach((pr, k) => {
      let spot: [number, number] | null = null;
      for (let attempt = 0; attempt < 90 && !spot; attempt++) {
        const rng = random(hash(`flower:${repo}:${pr.id}:${attempt}`));
        const angle = rng() * Math.PI * 2;
        const reach = 1.75 + Math.sqrt(k + attempt * 0.55) * 0.95 * (0.78 + rng() * 0.5) + rng() * 0.7;
        const x = cx + Math.cos(angle) * reach;
        const z = cz + Math.sin(angle) * reach;
        if (!spotOnLand(x, z, boundary, 1.5)) continue;
        if (Math.hypot(x - cx, z - cz) < 1.65) continue;
        if (centers.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 1.7)) continue;
        if (occupied.isFree(x, z, FLOWER_GAP)) {
          spot = [x, z];
          break;
        }
      }
      if (!spot) {
        for (let ring = 2; ring < boundary && !spot; ring += 1.5) {
          for (let a = 0; a < 28 && !spot; a++) {
            const ang = (a / 28) * Math.PI * 2 + ring * 0.7;
            const x = cx + Math.cos(ang) * ring, z = cz + Math.sin(ang) * ring;
            if (!spotOnLand(x, z, boundary, 1.5)) continue;
            if (centers.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 1.7)) continue;
            if (occupied.isFree(x, z, FLOWER_GAP)) spot = [x, z];
          }
        }
      }
      if (!spot) {
        const ang = (hash("tight:" + pr.id) / 4294967296) * Math.PI * 2;
        const r = 2 + (k % 24) * 0.55;
        spot = [cx + Math.cos(ang) * r, cz + Math.sin(ang) * r];
      }
      occupied.add(spot[0], spot[1]);
      flowers.set(pr.id, [spot[0], 0, spot[1]]);
    });
  }
  const flowerHash = new SpatialHash(2.3);
  for (const [, [fx, , fz]] of flowers) flowerHash.add(fx, fz);
  // 3. More trees and shrubs as the garden grows (open-world feel).
  const trees: [number, number, number][] = [];
  const targetTrees = Math.round(Math.min(85, 4 + Math.sqrt(count) * 2.2));
  const trng = random(hash("trees:" + count));
  for (let tries = 0; tries < targetTrees * 140 && trees.length < targetTrees; tries++) {
    const a = trng() * Math.PI * 2;
    const rad = 13.5 + Math.pow(trng(), 0.7) * Math.max(2, boundary - 17);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const size = 0.85 + trng() * 0.85;
    if (!spotOnLand(x, z, boundary, 3.6)) continue;
    if (baseTrees.some(([tx, tz, ts]) => Math.hypot(x - tx, z - tz) < ts * 1.3 + size * 1.3)) continue;
    if (centers.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 2.6 + size)) continue;
    if (!flowerHash.isFree(x, z, 2.2)) continue;
    if (trees.some(([tx, tz, ts]) => Math.hypot(x - tx, z - tz) < (ts + size) * 2.2)) continue;
    trees.push([x, z, size]);
  }
  const bushCount = Math.min(120, Math.round(8 + count * 0.12));
  const bushes: [number, number, number][] = [];
  const brng = random(hash("bushes:" + count));
  for (let tries = 0; tries < bushCount * 60 && bushes.length < bushCount; tries++) {
    const a = brng() * Math.PI * 2;
    const rad = 9.5 + Math.sqrt(brng()) * Math.max(2, boundary - 10.5);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const size = 0.35 + brng() * 0.5;
    if (!spotOnLand(x, z, boundary, 1.4)) continue;
    if (baseTrees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 1.6)) continue;
    if (centers.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 1.4)) continue;
    if (!flowerHash.isFree(x, z, 1.1)) continue;
    bushes.push([x, z, size]);
  }
  const rockCount = Math.min(90, Math.round(10 + count * 0.08));
  const rocks: [number, number, number][] = [];
  const rrng = random(hash("rocks:" + count));
  for (let tries = 0; tries < rockCount * 50 && rocks.length < rockCount; tries++) {
    const a = rrng() * Math.PI * 2;
    const rad = 11 + Math.sqrt(rrng()) * Math.max(2, boundary - 11.8);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const size = 0.25 + rrng() * 0.45;
    if (!spotOnLand(x, z, boundary, 1.2)) continue;
    if (baseTrees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 1.8)) continue;
    if (centers.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 1.8)) continue;
    if (!flowerHash.isFree(x, z, 2.6)) continue;
    rocks.push([x, z, size]);
  }
  const layout: WorldLayout = { boundary, flowers, repoCenters, trees, bushes, rocks };
  if (layoutCache.size > 6) layoutCache.clear();
  layoutCache.set(key, layout);
  return layout;
}
export function flowerPositionMap(prs: Contribution[]) {
  return worldLayout(prs).flowers;
}
export function flowerPositionFor(
  pr: Contribution,
  map: Map<number, [number, number, number]>,
): [number, number, number] {
  return map.get(pr.id) || flowerPosition(pr.id);
}
export function flowerPosition(id: number): [number, number, number] {
  const rng = random(hash("spot:" + id));
  for (let attempt = 0; attempt < 200; attempt++) {
    const a = rng() * Math.PI * 2;
    const rad = 11 + Math.sqrt(rng()) * 24;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (pondRadius(x, z) < 1.2) continue;
    if (onPath(x, z) || nearBridge(x, z)) continue;
    if (baseTrees.some(([tx, tz, ts]) => Math.hypot(x - tx, z - tz) < ts * 0.8 + 1)) continue;
    return [x, 0, z];
  }
  return [12 + (id % 5), 0, 12];
}
export function sceneryFor(count: number): SceneryLayout {
  const repoCount = Math.max(1, Math.min(24, Math.ceil(count / 25)));
  const fake: Contribution[] = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    title: "",
    repository: `garden/repo-${i % repoCount}`,
    url: "",
    status: "merged",
    date: "",
    description: "",
  }));
  const layout = worldLayout(fake);
  return {
    trees: layout.trees,
    bushes: layout.bushes,
    rocks: layout.rocks,
    boundary: layout.boundary,
  };
}
export function eventDate(p: Contribution) {
  const raw =
    p.status === "merged"
      ? p.mergedAt || p.date
      : p.status === "closed"
        ? p.closedAt || p.updated || p.date
        : p.createdAt || p.date;
  const t = Date.parse(raw || "");
  return Number.isFinite(t) ? t : 0;
}
