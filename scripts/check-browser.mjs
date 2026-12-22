import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {}),
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("429"))
      errors.push(m.text());
  });
  await page.goto("http://localhost:5173");
  await page.waitForSelector('canvas[data-mode="landing"]');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "/tmp/mergegarden-landing.png" });
  await page.getByText("Explore the sample garden").click();
  await page.waitForSelector('canvas[data-mode="exploring"]');
  const read = async () =>
    page.locator("canvas").evaluate((e) => ({ ...e.dataset }));
  const move = async (keys, ms) => {
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(ms);
    for (const k of keys) await page.keyboard.up(k);
  };
  assert.equal(
    (await read()).locked,
    "true",
    "entering the sample captures the mouse",
  );
  const yawBefore = Number((await read()).yaw);
  await page.mouse.move(820, 500);
  await page.waitForTimeout(100);
  assert.notEqual(
    Number((await read()).yaw),
    yawBefore,
    "mouse movement rotates without dragging",
  );
  // Restore heading so the bridge traversal checks remain deterministic.
  const yawAfter = Number((await read()).yaw);
  await page.evaluate(
    (delta) =>
      window.dispatchEvent(new MouseEvent("mousemove", { movementX: delta })),
    yawAfter / 0.004,
  );
  await page.waitForTimeout(200);
  const start = await read();
  await move(["w"], 750);
  const walked = await read();
  assert.ok(
    Number(start.z) - Number(walked.z) > 1,
    "walking moves the character",
  );
  await move(["Shift", "w"], 750);
  const ran = await read();
  assert.ok(
    Number(walked.z) - Number(ran.z) >
      (Number(start.z) - Number(walked.z)) * 1.3,
    "running is faster",
  );
  await page.keyboard.press("Space");
  await page.waitForTimeout(180);
  const jumped = await read();
  assert.ok(Number(jumped.y) > Number(ran.y) + 0.3, "jump lifts the character");
  await page.waitForTimeout(900);
  assert.ok(Number((await read()).y) < Number(jumped.y), "character lands");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor();
  const paused = await read();
  await move(["w"], 300);
  assert.equal((await read()).z, paused.z, "pause freezes movement");
  await page.getByRole("button", { name: "Back to the garden" }).click();
  await page.waitForTimeout(300);
  await move(["w"], 1800);
  const bridge = await read();
  assert.ok(Number(bridge.y) > 0.5, "arched bridge supports the character");
  await page.screenshot({ path: "/tmp/mergegarden-play.png" });
  await page.keyboard.press("m");
  await page.getByRole("dialog").waitFor();
  await page
    .getByRole("button", { name: /Making the little things/ })
    .first()
    .click();
  await page.getByText("CONTRIBUTION", { exact: false }).first().waitFor();
  await page.screenshot({ path: "/tmp/mergegarden-memory.png" });
  await page.getByRole("button", { name: "Replay bloom" }).click();
  await page.getByText("A BLOOM, REMEMBERED · REPLAY").waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/tmp/mergegarden-bud.png" });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: "/tmp/mergegarden-bloom.png" });
  await page.getByRole("button", { name: "Return to garden" }).click();
  await page.keyboard.press("p");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Capture painting" }).click();
  assert.ok((await download).suggestedFilename().endsWith(".png"));
  await page.getByRole("button", { name: "Return · P" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Change garden" }).click();
  await page.route("**/api/memory", (route) =>
    route.fulfill({
      json: {
        memory: "Improves the garden layout.",
        changes: ["Adjusts the garden layout component."],
        source: "ai",
        coverage: "Test fixture",
      },
    }),
  );
  await page.route("**/api/pr/fixture/**", (route) =>
    route.fulfill({ json: { reviewers: [] } }),
  );
  await page.route("**/api/garden/fixture", (route) =>
    route.fulfill({
      json: {
        profile: { login: "fixture" },
        total: 1,
        contributions: [
          {
            id: 100,
            title: "A verified test contribution",
            repository: "fixture/garden",
            url: "https://github.com/fixture/garden/pull/1",
            status: "merged",
            date: "2026-01-01",
            description: "Test fixture.",
          },
        ],
      },
    }),
  );
  await page.getByLabel("PLANT YOUR GITHUB GARDEN").fill("fixture");
  await page.getByRole("button", { name: "Enter garden" }).click();
  await page.getByText("Painted by fixture", { exact: true }).waitFor();
  assert.equal((await read()).mode, "exploring");
  await page.keyboard.press("m");
  await page
    .getByRole("button", { name: /A verified test contribution/ })
    .click();
  assert.equal(
    await page
      .getByRole("link", { name: "View pull request" })
      .getAttribute("href"),
    "https://github.com/fixture/garden/pull/1",
  );
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        passed: [
          "walk",
          "run",
          "jump",
          "land",
          "pause",
          "bridge",
          "journal",
          "memory",
          "bloom replay",
          "photo download",
          "GitHub fixture",
          "PR URL",
        ],
        start,
        walked,
        ran,
        jumped,
        bridge,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
