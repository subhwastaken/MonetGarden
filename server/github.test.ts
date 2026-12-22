import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchAllPullRequests } from "./github";
test("GraphQL pagination loads all PRs with progress and dates", async () => {
  const pages = [0, 1, 2].map((page) => ({
    issueCount: 250,
    pageInfo: { hasNextPage: page < 2, endCursor: `cursor${page}` },
    nodes: Array.from({ length: page < 2 ? 100 : 50 }, (_, i) => ({
      fullDatabaseId: String(page * 100 + i + 1),
      number: page * 100 + i + 1,
      title: "PR " + (page * 100 + i + 1),
      url: `https://github.com/a/b/pull/${page * 100 + i + 1}`,
      state: "MERGED",
      isDraft: false,
      createdAt: "2026-01-01T00:00:00Z",
      closedAt: "2026-01-02T00:00:00Z",
      mergedAt: "2026-01-02T00:00:00Z",
      updatedAt: "2026-01-02T00:00:00Z",
      body: "Body",
      repository: { nameWithOwner: "a/b" },
      author: { login: "octo" },
    })),
  }));
  const calls: any[] = [];
  const progress: number[] = [];
  const result = await fetchAllPullRequests({
    username: "octo",
    token: "secret",
    fetchImpl: (async (_url: string, init: any) => {
      const body = JSON.parse(String(init.body));
      calls.push(body.variables);
      return new Response(JSON.stringify({ data: { search: pages[calls.length - 1] } }), {
        status: 200,
      });
    }) as any,
    onPage: (p) => progress.push(p.loaded),
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].after, null);
  assert.equal(calls[2].after, "cursor1");
  assert.equal(result.contributions.length, 250);
  assert.equal(result.total, 250);
  assert.equal(result.partial, false);
  assert.deepEqual(progress, [100, 200, 250]);
  assert.equal(result.contributions[0].status, "merged");
  assert.equal(result.contributions[0].mergedAt, "2026-01-02T00:00:00Z");
  assert.equal(result.contributions[0].repository, "a/b");
});
test("GraphQL failure falls back to paginated REST search", async () => {
  const urls: string[] = [];
  const result = await fetchAllPullRequests({
    username: "octo",
    token: "secret",
    fetchImpl: (async (url: string) => {
      urls.push(String(url));
      if (String(url).includes("/graphql"))
        return new Response(JSON.stringify({ errors: [{ message: "bad" }] }), {
          status: 200,
        });
      return new Response(
        JSON.stringify({
          total_count: 2,
          items: [
            {
              id: 1,
              title: "One",
              repository_url: "https://api.github.com/repos/a/b",
              html_url: "https://github.com/a/b/pull/1",
              state: "open",
              draft: true,
              created_at: "2026-01-01T00:00:00Z",
            },
            {
              id: 2,
              title: "Two",
              repository_url: "https://api.github.com/repos/a/b",
              html_url: "https://github.com/a/b/pull/2",
              state: "closed",
              closed_at: "2026-02-01T00:00:00Z",
              created_at: "2026-01-01T00:00:00Z",
              pull_request: {},
            },
          ],
        }),
        { status: 200 },
      );
    }) as any,
  });
  assert.ok(urls.some((u) => u.includes("/graphql")));
  assert.ok(urls.some((u) => u.includes("per_page=100")));
  assert.equal(result.contributions.length, 2);
  assert.equal(result.contributions[0].status, "draft");
  assert.equal(result.contributions[1].status, "closed");
  assert.equal(result.contributions[1].closedAt, "2026-02-01T00:00:00Z");
});
test("REST rate limit on the first page reports 429", async () => {
  await assert.rejects(
    fetchAllPullRequests({
      username: "octo",
      fetchImpl: (async () => new Response("{}", { status: 429 })) as any,
    }),
    (e: any) => e.status === 429,
  );
});
test("REST rate limit after some pages returns partial data", async () => {
  let call = 0;
  const result = await fetchAllPullRequests({
    username: "octo",
    fetchImpl: (async () => {
      call++;
      if (call === 1)
        return new Response(
          JSON.stringify({
            total_count: 150,
            items: Array.from({ length: 100 }, (_, i) => ({
              id: i + 1,
              title: "PR",
              repository_url: "https://api.github.com/repos/a/b",
              html_url: `https://github.com/a/b/pull/${i + 1}`,
              state: "closed",
              created_at: "2026-01-01T00:00:00Z",
              pull_request: { merged_at: "2026-01-03T00:00:00Z" },
            })),
          }),
          { status: 200 },
        );
      return new Response("{}", { status: 403 });
    }) as any,
  });
  assert.equal(result.contributions.length, 100);
  assert.equal(result.partial, true);
  assert.ok(result.notice?.includes("rate limit"));
});
