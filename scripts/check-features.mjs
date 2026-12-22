import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { worldLayout, pondRadius } from "../src/data/garden.ts";

const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
const errors = [];
const attach = (page) => {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("429")) errors.push(m.text());
  });
};
const read = (page) => page.locator("canvas").evaluate((e) => ({ ...e.dataset }));

// Look: yaw changes by -movementX * 0.004. Drag events work with or without pointer lock.
async function face(page, yaw) {
  const s = await read(page);
  const turn = Math.atan2(
    Math.sin(Number(s.yaw) - yaw),
    Math.cos(Number(s.yaw) - yaw),
  );
  if (Math.abs(turn) < 0.008) return;
  await page.evaluate(
    (mx) =>
      window.dispatchEvent(
        new MouseEvent("mousemove", { movementX: mx, buttons: 1 }),
      ),
    turn / 0.004,
  );
  await page.waitForTimeout(70);
}

async function walkTo(page, tx, tz, { stop, tol = 0.6, label = "spot" } = {}) {
  for (let step = 0; step < 70; step++) {
    const s = await read(page);
    if (stop?.(s)) return s;
    const px = Number(s.x),
      pz = Number(s.z);
    const d = Math.hypot(tx - px, tz - pz);
    if (d < tol) return s;
    await face(page, Math.atan2(-(tx - px), -(tz - pz)));
    await page.keyboard.down("w");
    await page.waitForTimeout(Math.min(650, Math.max(120, (d / 3.5) * 1000)));
    await page.keyboard.up("w");
    await page.waitForTimeout(60);
    const n = await read(page);
    if (stop?.(n)) return n;
    const moved = Math.hypot(Number(n.x) - px, Number(n.z) - pz);
    if (moved < 0.15) {
      // Steer around a tree or rock, then try again.
      const key = step % 2 ? "d" : "a";
      await page.keyboard.down(key);
      await page.waitForTimeout(450);
      await page.keyboard.up(key);
      await page.waitForTimeout(60);
    }
  }
  const s = await read(page);
  throw new Error(
    `walkTo ${label} (${tx.toFixed(1)}, ${tz.toFixed(1)}) stopped at (${s.x}, ${s.z})`,
  );
}

function crossesPond(ax, az, bx, bz) {
  for (let i = 1; i < 30; i++) {
    const t = i / 30;
    const x = ax + (bx - ax) * t,
      z = az + (bz - az) * t;
    if (pondRadius(x, z) < 1.25 && Math.abs(x) > 1.45) return true;
  }
  return false;
}

// Walk around the pond on land when the straight line crosses water.
async function travel(page, tx, tz, opts) {
  const s = await read(page);
  const px = Number(s.x),
    pz = Number(s.z);
  if (crossesPond(px, pz, tx, tz)) {
    const a0 = Math.atan2(pz / 5.6, px / 8.4);
    const a1 = Math.atan2(tz / 5.6, tx / 8.4);
    const diff = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    const steps = Math.max(1, Math.ceil(Math.abs(diff) / 0.45));
    for (let i = 1; i <= steps; i++) {
      const a = a0 + (diff * i) / steps;
      const k = i === 1 ? 1.9 : 1.7;
      await walkTo(page, Math.cos(a) * 8.4 * k, Math.sin(a) * 5.6 * k, {
        label: "pond path",
      });
    }
  }
  return walkTo(page, tx, tz, opts);
}

try {
  // ---------- Butterflies / reviewer clicks + night persistence ----------
  let page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  attach(page);
  const contributions = Array.from({ length: 22 }, (_, i) => ({
    id: i + 1,
    title: "Fixture PR " + (i + 1),
    repository: "fixture/garden",
    url: i === 21 ? "https://github.com/fixture/garden/pull/22" : "",
    status: i === 21 ? "merged" : "closed",
    date: "2026-11-0" + ((i % 9) + 1),
    createdAt: "2026-11-01",
    closedAt: i === 21 ? null : "2026-11-05",
    mergedAt: i === 21 ? "2026-11-20" : null,
    updated: "2026-11-20",
    description: "Fixture.",
    author: i === 21 ? "fixture" : "someone",
  }));
  const target = worldLayout(contributions).flowers.get(22);
  assert.ok(target, "PR 22 has a flower in the repo cluster");
  await page.route("**/api/garden/fixture", (route) =>
    route.fulfill({
      json: { profile: { login: "fixture" }, total: 22, contributions },
    }),
  );
  await page.route("**/api/pr/fixture/garden/22", (route) =>
    route.fulfill({
      json: {
        reviewers: [
          "fixture",
          "dependabot[bot]",
          "alice",
          "bob",
          "carol",
          "dave",
          "erin",
          "frank",
        ],
      },
    }),
  );
  await page.goto("http://localhost:5173", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('canvas[data-mode="landing"]');
  await page.getByLabel("PLANT YOUR GITHUB GARDEN").fill("fixture");
  await page.getByRole("button", { name: "Enter garden" }).click();
  await page.waitForSelector('canvas[data-mode="exploring"]');
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /Click to explore/ }).click();
  await page.waitForTimeout(200);
  // Walk from spawn to the random flower of PR 22 in its repository cluster.
  await travel(page, target[0], target[2], {
    stop: (s) => s.near === "22",
    label: "PR 22 flower",
  });
  await page.waitForFunction(
    () => document.querySelector("canvas")?.dataset.butterfly === "alice",
    null,
    { timeout: 8000 },
  );
  const state = await read(page);
  assert.equal(state.near, "22", "player stands near the flower");
  // Aim the pointer-lock crosshair at the butterfly, then click.
  const move = (mx, my) =>
    page.evaluate(
      ([x, y]) =>
        window.dispatchEvent(new MouseEvent("mousemove", { movementX: x, movementY: y })),
      [mx, my],
    );
  const center = (s) => ({ x: Number(s.butterflyX) - 640, y: Number(s.butterflyY) - 450 });
  await page.waitForTimeout(400);
  const s0 = await read(page);
  const e0 = center(s0);
  assert.ok(
    Math.abs(e0.x) < 620 && Math.abs(e0.y) < 420,
    `butterfly on screen ${JSON.stringify(e0)}`,
  );
  // Probe the look sensitivity, then steer the crosshair in small steps.
  await move(80, 0);
  await page.waitForTimeout(400);
  const e1 = center(await read(page));
  await move(0, 80);
  await page.waitForTimeout(400);
  const e2 = center(await read(page));
  const sx = (e1.x - e0.x) / 80 || -3;
  const sy = (e2.y - e1.y) / 80 || -3;
  const clamp = (v) => Math.max(-160, Math.min(160, v));
  for (let i = 0; i < 14; i++) {
    const cur = center(await read(page));
    if (Math.hypot(cur.x, cur.y) < 30) break;
    await move(clamp(-cur.x / sx), clamp(-cur.y / sy));
    await page.waitForTimeout(320);
  }
  const aimed = center(await read(page));
  assert.ok(
    Math.hypot(aimed.x, aimed.y) < 45,
    `butterfly under the crosshair (${aimed.x.toFixed(0)}, ${aimed.y.toFixed(0)})`,
  );
  await page.screenshot({ path: "/tmp/monetgarden-features-butterfly.png" });
  // Click without moving the mouse: pointer lock aims from the screen center.
  await page.mouse.down();
  await page.mouse.up();
  await page.getByRole("dialog").waitFor();
  const login = (await page.locator('[role="dialog"] h2').textContent())
    .trim()
    .replace(/^@/, "");
  assert.ok(
    ["alice", "bob", "carol", "dave", "erin"].includes(login),
    `a human reviewer butterfly opened (${login})`,
  );
  const link = page.getByRole("link", { name: new RegExp(`${login}'s GitHub profile`) });
  assert.equal(await link.getAttribute("href"), `https://github.com/${login}`);
  await page.getByRole("button", { name: "Back to garden" }).click();
  await page.waitForTimeout(300);
  // Night toggle persists across reload.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Back to the garden" }).click();
  await page.waitForTimeout(200);
  await page.getByRole("button", { name: /night garden/i }).click();
  await page.waitForTimeout(2300);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("night")), true);
  assert.equal(await page.evaluate(() => localStorage.getItem("mg-night")), "true");
  // Look at the new flowers in night mode: field close-up and detailed bloom.
  await page.screenshot({ path: "/tmp/monetgarden-features-night-flowers.png" });
  await page.keyboard.press("e");
  await page.getByRole("button", { name: /Replay bloom/ }).click();
  await page.waitForTimeout(5600);
  await page.screenshot({ path: "/tmp/monetgarden-features-night-bloom.png" });
  await page.getByRole("button", { name: "Return to garden" }).click();
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForSelector('canvas[data-mode="landing"]');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("night")), true);
  await page.close();

  // ---------- Time-lapse with 30d has >=5 PRs ----------
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  attach(page);
  const now = Date.now();
  const recent = Array.from({ length: 8 }, (_, i) => {
    const created = new Date(now - (9 - i) * 2 * 86400000).toISOString();
    const merged = new Date(now - (8 - i) * 2 * 86400000).toISOString();
    return {
      id: i + 1,
      title: "Recent PR " + (i + 1),
      repository: "recent/garden",
      url: "",
      status: "merged",
      date: merged,
      createdAt: created,
      mergedAt: merged,
      closedAt: null,
      updated: merged,
      description: "Recent.",
    };
  });
  await page.route("**/api/garden/recent", (route) =>
    route.fulfill({
      json: {
        profile: { login: "recent" },
        total: 8,
        contributions: recent,
      },
    }),
  );
  let musicRequested = false;
  page.on("request", (r) => {
    if (r.url().includes("garden-ambient.mp3")) musicRequested = true;
  });
  await page.goto("http://localhost:5173", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('canvas[data-mode="landing"]');
  await page.getByLabel("PLANT YOUR GITHUB GARDEN").fill("recent");
  await page.getByRole("button", { name: "Enter garden" }).click();
  await page.waitForSelector('canvas[data-mode="exploring"]');
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Unmute sound" }).click();
  await page.waitForTimeout(600);
  assert.equal(musicRequested, true, "licensed music track loads when sound is on");
  await page.getByRole("button", { name: "Watch my garden grow" }).click();
  await page.getByRole("button", { name: "Last 30 days" }).click();
  await page.waitForTimeout(300);
  assert.equal((await read(page)).mode, "timelapse");
  const firstDate = await page.locator(".timelapse-overlay h2").textContent();
  await page.waitForTimeout(1000);
  const secondDate = await page.locator(".timelapse-overlay h2").textContent();
  assert.notEqual(firstDate, secondDate, "date counter advances");
  await page.screenshot({ path: "/tmp/monetgarden-features-timelapse.png" });
  await page.getByRole("button", { name: /Skip time-lapse/ }).click();
  await page.waitForTimeout(900);
  const end = await read(page);
  assert.equal(end.mode, "exploring", "controls return after time-lapse");
  await page.keyboard.down("w");
  await page.waitForTimeout(500);
  await page.keyboard.up("w");
  const moved = await read(page);
  assert.ok(
    Math.hypot(Number(moved.x) - Number(end.x), Number(moved.z) - Number(end.z)) > 0.6,
    "movement works again after time-lapse",
  );
  await page.close();

  // ---------- 1000 PR stress garden across many repositories ----------
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  attach(page);
  const statuses = ["merged", "merged", "merged", "open", "closed", "draft"];
  const many = Array.from({ length: 1000 }, (_, i) => {
    const t = new Date(now - (1000 - i) * 3 * 3600000).toISOString();
    const st = statuses[i % statuses.length];
    return {
      id: i + 1,
      title: "PR " + (i + 1),
      repository: "big/r" + (i % 10),
      url: "",
      status: st,
      date: t,
      createdAt: t,
      mergedAt: st === "merged" ? t : null,
      closedAt: st === "closed" ? t : null,
      updated: t,
      description: "Big garden.",
    };
  });
  await page.route("**/api/garden/stress", (route) =>
    route.fulfill({ json: { profile: { login: "stress" }, total: 1000, contributions: many } }),
  );
  await page.goto("http://localhost:5173", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('canvas[data-mode="landing"]');
  await page.getByLabel("PLANT YOUR GITHUB GARDEN").fill("stress");
  await page.getByRole("button", { name: "Enter garden" }).click();
  await page.waitForSelector('canvas[data-mode="exploring"]');
  await page.waitForTimeout(1500);
  const stress = await read(page);
  assert.equal(stress.flowers, "1000", "1000 plants are planted");
  assert.ok(
    Number(stress.extraTrees) > 4,
    `the open world grows more trees (${stress.extraTrees})`,
  );
  const frames = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0;
        const start = performance.now();
        const tick = () => {
          n++;
          if (performance.now() - start > 1500) resolve({ n, ms: performance.now() - start });
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.screenshot({ path: "/tmp/monetgarden-features-1000.png" });
  await page.close();

  // ---------- NDJSON loading progress, fish prompt ----------
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  attach(page);
  await page.route("**/api/garden/streamtest", async (route) => {
    await new Promise((r) => setTimeout(r, 500));
    const snap = {
      profile: { login: "streamtest" },
      total: 3,
      contributions: recent.slice(0, 3).map((c) => ({ ...c, id: c.id + 100 })),
    };
    await route.fulfill({
      status: 200,
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({ type: "progress", loaded: 2, total: 3, page: 1 }) +
        "\n" +
        JSON.stringify({ type: "done", snapshot: snap }) +
        "\n",
    });
  });
  await page.goto("http://localhost:5173", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('canvas[data-mode="landing"]');
  await page.getByLabel("PLANT YOUR GITHUB GARDEN").fill("streamtest");
  await page.getByRole("button", { name: "Enter garden" }).click();
  await page.getByText(/Planting \d+ of/).waitFor({ timeout: 2000 });
  await page.waitForSelector('canvas[data-mode="exploring"]');
  assert.equal((await read(page)).flowers, "3", "streamed garden loads");
  await page.waitForTimeout(500);
  // Pick a pond bank spot clear of flowers, petals and trees.
  const streamLayout = worldLayout(recent.slice(0, 3).map((c) => ({ ...c, id: c.id + 100 })));
  const streamFlowers = [...streamLayout.flowers.values()];
  const petalSpots = [
    [0, 12],
    [1, 8],
    [0, -9],
    [-3, -14],
    [2, 22],
    [-19, 10],
    [17, -3],
    [0, -21],
  ];
  let bank = null;
  for (let deg = 15; deg <= 165; deg += 5) {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 8.4 * 1.35;
    const z = Math.sin(a) * 5.6 * 1.35;
    if (Math.abs(x) <= 2) continue;
    if (petalSpots.some(([px, pz]) => Math.hypot(x - px, z - pz) < 2.6)) continue;
    if (streamFlowers.some(([fx, , fz]) => Math.hypot(x - fx, z - fz) < 2.2)) continue;
    bank = [x, z];
    break;
  }
  assert.ok(bank, "found a clear pond bank spot");
  await travel(page, bank[0], bank[1], { tol: 0.4, label: "pond bank" });
  await page.waitForTimeout(400);
  const nearPond = await read(page);
  assert.equal(nearPond.nearFish, "true", `player stands at the pond edge (${nearPond.x},${nearPond.z})`);
  await page.getByRole("button", { name: /Pond fish/ }).waitFor({ timeout: 3000 });
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  await page.close();
  console.log(
    JSON.stringify({
      passed: [
        "butterfly click",
        "reviewer link",
        "night persistence",
        "night flowers screenshot",
        "music load",
        "time-lapse 30d",
        "skip",
        "controls restored",
        "1000 PR garden",
        "extra trees",
        "loading progress",
        "fish prompt",
      ],
      stressFps: ((frames.n / frames.ms) * 1000).toFixed(1),
      errors,
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
