import { chromium } from "@playwright/test";
import { worldLayout, pondRadius } from "../src/data/garden.ts";

const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("429")) errors.push(m.text());
});
const read = (p) => p.locator("canvas").evaluate((e) => ({ ...e.dataset }));
async function face(yaw) {
  const s = await read(page);
  const turn = Math.atan2(Math.sin(Number(s.yaw) - yaw), Math.cos(Number(s.yaw) - yaw));
  if (Math.abs(turn) < 0.008) return;
  await page.evaluate(
    (mx) => window.dispatchEvent(new MouseEvent("mousemove", { movementX: mx, buttons: 1 })),
    turn / 0.004,
  );
  await page.waitForTimeout(70);
}
async function walkTo(tx, tz, { stop, tol = 0.6 } = {}) {
  for (let step = 0; step < 70; step++) {
    const s = await read(page);
    if (stop?.(s)) return s;
    const px = Number(s.x), pz = Number(s.z);
    const d = Math.hypot(tx - px, tz - pz);
    if (d < tol) return s;
    await face(Math.atan2(-(tx - px), -(tz - pz)));
    await page.keyboard.down("w");
    await page.waitForTimeout(Math.min(650, Math.max(120, (d / 3.5) * 1000)));
    await page.keyboard.up("w");
    await page.waitForTimeout(60);
    const n = await read(page);
    if (stop?.(n)) return n;
    const moved = Math.hypot(Number(n.x) - px, Number(n.z) - pz);
    if (moved < 0.15) {
      const key = step % 2 ? "d" : "a";
      await page.keyboard.down(key);
      await page.waitForTimeout(450);
      await page.keyboard.up(key);
      await page.waitForTimeout(60);
    }
  }
  const s = await read(page);
  throw new Error(`walkTo (${tx.toFixed(1)}, ${tz.toFixed(1)}) stopped at (${s.x}, ${s.z})`);
}
function crossesPond(ax, az, bx, bz) {
  for (let i = 1; i < 30; i++) {
    const t = i / 30;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (pondRadius(x, z) < 1.25 && Math.abs(x) > 1.45) return true;
  }
  return false;
}
async function travel(tx, tz, opts) {
  const s = await read(page);
  const px = Number(s.x), pz = Number(s.z);
  if (crossesPond(px, pz, tx, tz)) {
    const a0 = Math.atan2(pz / 5.6, px / 8.4);
    const a1 = Math.atan2(tz / 5.6, tx / 8.4);
    const diff = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    const steps = Math.max(1, Math.ceil(Math.abs(diff) / 0.45));
    for (let i = 1; i <= steps; i++) {
      const a = a0 + (diff * i) / steps;
      const k = i === 1 ? 1.9 : 1.7;
      await walkTo(Math.cos(a) * 8.4 * k, Math.sin(a) * 5.6 * k);
    }
  }
  return walkTo(tx, tz, opts);
}

const statuses = ["merged", "open", "closed", "draft"];
const contributions = Array.from({ length: 22 }, (_, i) => {
  const status = statuses[i % 4];
  return {
    id: i + 1,
    title: "Fixture PR " + (i + 1),
    repository: "fixture/garden",
    url: i === 20 ? "https://github.com/fixture/garden/pull/21" : "",
    status,
    date: "2026-11-0" + ((i % 9) + 1),
    createdAt: "2026-11-01",
    closedAt: status === "closed" ? "2026-11-05" : null,
    mergedAt: status === "merged" ? "2026-11-20" : null,
    updated: "2026-11-20",
    description: "Fixture.",
    author: "fixture",
  };
});
const layout = worldLayout(contributions);
const targetId = 21;
const target = layout.flowers.get(targetId);
const center = layout.repoCenters.get("fixture/garden");
await page.route("**/api/garden/fixture", (route) =>
  route.fulfill({ json: { profile: { login: "fixture" }, total: 22, contributions } }),
);
await page.route("**/api/pr/fixture/garden/21", (route) =>
  route.fulfill({ json: { reviewers: ["alice", "bob"] } }),
);
await page.goto("http://localhost:5173", { waitUntil: "domcontentloaded" });
await page.waitForSelector('canvas[data-mode="landing"]');
const enterIntro = page.getByRole("button", { name: /Yes, enter/ });
if (await enterIntro.count()) {
  await enterIntro.click();
  await page.waitForTimeout(1200);
}
await page.getByLabel("PLANT YOUR GITHUB GARDEN").fill("fixture");
await page.getByRole("button", { name: /Enter garden/ }).click();
await page.waitForSelector('canvas[data-mode="exploring"]');
await page.waitForTimeout(600);
await page.getByRole("button", { name: /Click to explore/ }).click();
await page.waitForTimeout(300);
// Stand a little back from the merged flower, looking toward the cluster.
const dx = target[0] - center[0], dz = target[2] - center[2];
const len = Math.hypot(dx, dz) || 1;
const stand = [target[0] + (dx / len) * 1.3, target[2] + (dz / len) * 1.3];
await travel(stand[0], stand[1], { stop: (s) => s.near === String(targetId) });
await face(Math.atan2(-(center[0] - Number((await read(page)).x)), -(center[2] - Number((await read(page)).z))));
await page.waitForTimeout(1200);
await page.screenshot({ path: "/tmp/mg-ghibli-day.png" });
// Detailed bloom replay.
await page.keyboard.press("e");
await page.getByRole("button", { name: /Replay bloom/ }).click();
await page.waitForTimeout(5600);
await page.screenshot({ path: "/tmp/mg-ghibli-bloom.png" });
await page.getByRole("button", { name: /Return to garden/ }).click();
await page.waitForTimeout(500);
// Night view.
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /Back to the garden/ }).click();
await page.waitForTimeout(250);
await page.getByRole("button", { name: /night garden/i }).click();
await page.waitForTimeout(2400);
await page.screenshot({ path: "/tmp/mg-ghibli-night.png" });
console.log(JSON.stringify({ errors, target, stand, near: (await read(page)).near }));
await browser.close();
