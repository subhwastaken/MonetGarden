import { test } from "node:test";
import assert from "node:assert/strict";
import {
  flowerPosition,
  flowerPositionMap,
  worldLayout,
  newlyMerged,
  sample,
  canWalk,
  ground,
  terrain,
  pondRadius,
  worldRadius,
  sceneryFor,
  eventDate,
  type Contribution,
} from "./garden";
import { buildTimeline, timelineTimeAt, latestMerged, filterReviewers } from "./timeline";
test("placement is stable regardless of load order", () => {
  assert.deepEqual(flowerPosition(17), flowerPosition(17));
  assert.notDeepEqual(flowerPosition(17), flowerPosition(18));
});
test("one spaced flower per PR, grouped around its repository board", () => {
  const repoCount = 20;
  const prs: Contribution[] = Array.from({ length: 1000 }, (_, i) => ({
    ...sample.contributions[0],
    id: i + 1,
    repository: `garden/repo-${i % repoCount}`,
  }));
  const layout = worldLayout(prs);
  const map = layout.flowers;
  assert.equal(map.size, 1000);
  assert.equal(layout.repoCenters.size, repoCount);
  const pts = [...map.values()];
  // Every flower is on land outside the pond and bridge.
  for (const [x, , z] of pts) {
    assert.ok(pondRadius(x, z) > 1.2, `flower at ${x},${z} is not in the pond`);
    assert.ok(!(Math.abs(z) > 6 && Math.abs(x - 3 * Math.sin(z * 0.12)) < 2.6));
    assert.ok(Math.hypot(x, z) < layout.boundary);
  }
  // Neighbouring flowers keep a clickable gap.
  let min = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][2] - pts[j][2]);
      if (d < min) min = d;
    }
  }
  assert.ok(min > 1.4, `closest pair ${min}`);
  // Each repository has a board, well apart from the others, and its PRs
  // are planted around that board.
  const centers = [...layout.repoCenters.entries()];
  for (let i = 0; i < centers.length; i++) {
    for (let j = i + 1; j < centers.length; j++) {
      assert.ok(
        Math.hypot(centers[i][1][0] - centers[j][1][0], centers[i][1][2] - centers[j][1][2]) >= 8,
        "boards overlap",
      );
    }
    const [repo, c] = centers[i];
    const dists = prs
      .filter((p) => p.repository === repo)
      .map((p) => {
        const f = map.get(p.id)!;
        return Math.hypot(f[0] - c[0], f[2] - c[2]);
      });
    assert.equal(dists.length, 50);
    const avg = dists.reduce((a, b) => a + b, 0) / dists.length;
    assert.ok(avg > 2 && avg < 16, `${repo} flowers avg distance ${avg}`);
  }
  // Layout does not depend on the order the PRs were fetched in.
  const reversed = worldLayout([...prs].reverse());
  assert.deepEqual([...reversed.flowers.entries()], [...map.entries()]);
  assert.deepEqual([...reversed.repoCenters.entries()], [...layout.repoCenters.entries()]);
});
test("pond bed stays below the water plane", () => {
  for (let x = -8.4; x <= 8.4; x += 0.2)
    for (let z = -5.6; z <= 5.6; z += 0.2)
      if (x * x / 8.4 ** 2 + z * z / 5.6 ** 2 <= 1)
        assert.ok(terrain(x, z) < -0.1 || Math.abs(x) < 1.65, `${x},${z}`);
  assert.ok(terrain(0, 0) < -1);
  assert.ok(terrain(0, 12) > -0.2);
});
test("only observed open-to-merged transitions bloom", () => {
  const p = sample.contributions[0];
  assert.equal(newlyMerged([], [{ ...p, status: "merged" }]).length, 0);
  assert.equal(
    newlyMerged([{ ...p, status: "open" }], [{ ...p, status: "merged" }])
      .length,
    1,
  );
  assert.equal(
    newlyMerged([{ ...p, status: "merged" }], [{ ...p, status: "merged" }])
      .length,
    0,
  );
  assert.equal(
    newlyMerged([{ ...p, status: "closed" }], [{ ...p, status: "merged" }])
      .length,
    0,
  );
});
test("bridge is walkable and pond and boundary block entry", () => {
  assert.equal(canWalk(0, 0), true);
  assert.equal(canWalk(3, 0), false);
  assert.equal(canWalk(40, 0), false);
  assert.ok(ground(0, 0) > ground(0, 6));
});
test("world and scenery expand with PR count", () => {
  assert.ok(worldRadius(1000) > worldRadius(60));
  assert.ok(worldRadius(60) >= 35);
  const small = sceneryFor(12);
  const big = sceneryFor(1000);
  assert.ok(big.trees.length > small.trees.length);
  assert.ok(big.bushes.length >= small.bushes.length);
  for (const [x, z] of big.trees) assert.ok(pondRadius(x, z) > 1.2);
});
test("pooled garden has a unique slot per PR id", () => {
  const prs: Contribution[] = Array.from({ length: 300 }, (_, i) => ({
    ...sample.contributions[0],
    id: 5000 + i * 7,
  }));
  const map = flowerPositionMap(prs);
  const keys = new Set(
    [...map.values()].map(([x, , z]) => `${x.toFixed(3)}:${z.toFixed(3)}`),
  );
  assert.equal(keys.size, 300);
});
const NOW = Date.parse("2026-12-22T00:00:00Z");
function pr(id: number, status: Contribution["status"], iso: string): Contribution {
  return {
    id,
    title: "t" + id,
    repository: "a/b",
    url: "",
    status,
    date: iso,
    createdAt: iso,
    closedAt: status === "closed" ? iso : null,
    mergedAt: status === "merged" ? iso : null,
    description: "",
  };
}
test("timeline orders PRs by date and keeps old flowers standing in 30d", () => {
  const prs = [
    pr(1, "merged", "2025-01-01"),
    pr(2, "draft", "2026-12-10"),
    pr(3, "merged", "2026-12-15"),
    pr(4, "closed", "2026-12-18"),
  ];
  const plan = buildTimeline(prs, "30d", NOW);
  assert.equal(plan.before.length, 1);
  assert.equal(plan.during.length, 3);
  assert.deepEqual(plan.during.map((e) => e.pr.id), [2, 3, 4]);
  assert.ok(plan.start < Date.parse("2026-12-10"));
  const all = buildTimeline(prs, "all", NOW);
  assert.equal(all.before.length, 0);
  assert.deepEqual(all.during.map((e) => e.pr.id), [1, 2, 3, 4]);
  assert.equal(timelineTimeAt(all, 0), all.start);
  assert.equal(timelineTimeAt(all, 15000), all.end);
  assert.equal(latestMerged(prs, NOW)?.id, 3);
});
test("event date uses creation for open PRs and close date for closed PRs", () => {
  const open: Contribution = { ...pr(1, "open", "2026-01-01"), createdAt: "2026-01-01" };
  const closed: Contribution = {
    ...pr(2, "closed", "2026-01-01"),
    closedAt: "2026-02-01",
  };
  const merged: Contribution = {
    ...pr(3, "merged", "2026-01-01"),
    mergedAt: "2026-03-01",
  };
  assert.equal(eventDate(open), Date.parse("2026-01-01"));
  assert.equal(eventDate(closed), Date.parse("2026-02-01"));
  assert.equal(eventDate(merged), Date.parse("2026-03-01"));
});
test("reviewer filter removes author and bots and caps at five", () => {
  const reviews = [
    { user: { login: "author", type: "User" } },
    { user: { login: "dependabot[bot]", type: "Bot" } },
    { user: { login: "helper-bot", type: "Bot" } },
    { user: { login: "rita", type: "User" } },
    { user: { login: "rita", type: "User" } },
    { user: { login: "sam", type: "User" } },
    { user: { login: "lee", type: "User" } },
    { user: { login: "kim", type: "User" } },
    { user: { login: "jo", type: "User" } },
    { user: { login: "max", type: "User" } },
  ];
  const out = filterReviewers(reviews, "Author");
  assert.deepEqual(out, ["rita", "sam", "lee", "kim", "jo"]);
});
