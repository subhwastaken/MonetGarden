import { test } from "node:test";
import assert from "node:assert/strict";
import app from "../api/index";
test("API entry point rejects malformed input and has no login requirement", async () => {
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const base = `http://localhost:${address.port}`;
  try {
    const bad = await fetch(base + "/api/garden/not%20a%20username");
    assert.equal(bad.status, 400);
    for (const route of ["/api/auth/login", "/api/auth/callback", "/api/session"]) {
      const removed = await fetch(base + route);
      assert.equal(removed.status, 404);
    }
    const memory = await fetch(base + "/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(memory.status, 400);
    const missing = await fetch(base + "/api/missing");
    assert.equal(missing.status, 404);
    const health = await fetch(base + "/api/health");
    assert.equal(health.headers.get("cache-control"), "no-store");
    assert.deepEqual(await health.json(), { ok: true });
    assert.equal(health.headers.get("set-cookie"), null);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});

test("Gemini summaries use canonical public PR changes, not client claims", async () => {
  const originalFetch = globalThis.fetch;
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-only";
  let supplied = "";
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith("https://api.github.com/"))
      return new Response(
        JSON.stringify(
          url.includes("/files?")
            ? [
                {
                  filename: "src/layout.tsx",
                  status: "modified",
                  additions: 8,
                  deletions: 3,
                  patch: "-old layout\n+accessible layout",
                },
              ]
            : {
                title: "Improve layout",
                body: "Adds keyboard access",
                head: { sha: "test-revision" },
                base: { repo: { private: false } },
                additions: 8,
                deletions: 3,
                changed_files: 1,
              },
        ),
        { status: 200 },
      );
    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
      supplied = String(init?.body);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      memory: "Adds keyboard access to the layout.",
                      changes: ["Updates layout keyboard navigation."],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );
    }
    return originalFetch(input, init);
  };
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as { port: number };
  try {
    const r = await originalFetch(`http://localhost:${port}/api/memory`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Untrusted title",
        repository: "wrong/repo",
        description: "Untrusted description",
        url: "https://github.com/example/garden/pull/12",
      }),
    });
    assert.equal(r.status, 200);
    const result = await r.json();
    assert.equal(result.source, "ai");
    assert.equal(result.stats.changedFiles, 1);
    assert.ok(supplied.includes("src/layout.tsx"));
    assert.ok(supplied.includes("accessible layout"));
    assert.ok(!supplied.includes("Untrusted title"));
    const invalid = await originalFetch(`http://localhost:${port}/api/memory`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "x",
        repository: "x/y",
        description: "x",
        url: "https://untrusted.example/private",
      }),
    });
    assert.equal(invalid.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("public gardens use the server PAT without a session for JSON and streaming", async () => {
  const originalFetch = globalThis.fetch;
  const previousToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = "test-only-pat";
  let githubRequests = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith("https://api.github.com/")) return originalFetch(input, init);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-only-pat");
    githubRequests++;
    return Response.json(url.endsWith("/graphql") ? {
      data: { search: { issueCount: 0, nodes: [], pageInfo: { hasNextPage: false } } },
    } : { login: url.split("/").pop(), name: "Test Gardener", avatar_url: "" });
  };
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as { port: number };
  try {
    for (const stream of [false, true]) {
      const response = await originalFetch(`http://localhost:${port}/api/garden/${stream ? "stream-fixture" : "json-fixture"}`, {
        headers: { Accept: stream ? "application/x-ndjson" : "application/json" },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("set-cookie"), null);
      if (stream) {
        const events = (await response.text()).trim().split("\n").map(line => JSON.parse(line));
        assert.equal(events.at(-1).type, "done");
        assert.deepEqual(events.at(-1).snapshot.contributions, []);
      } else {
        assert.deepEqual((await response.json()).contributions, []);
      }
    }
    assert.equal(githubRequests, 4);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previousToken;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
