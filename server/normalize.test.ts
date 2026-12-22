import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize, validUsername } from "./normalize";
test("validate usernames before composing GitHub search", () => {
  for (const value of ["a", "subhwastaken", "name-with-dashes"])
    assert.equal(validUsername(value), true);
  for (const value of ["", "-name", "name-", "x is:private", "a/b", "a--b"])
    assert.equal(validUsername(value), false);
});
test("GitHub merge evidence takes precedence over closed state", () => {
  const base = {
    id: 1,
    title: "Fix",
    repository_url: "https://api.github.com/repos/a/b",
    html_url: "https://github.com/a/b/pull/1",
    state: "closed",
    created_at: "2026-01-01",
    pull_request: { merged_at: "2026-01-03" },
  };
  assert.equal(normalize(base).status, "merged");
  assert.equal(normalize({ ...base, pull_request: {} }).status, "closed");
  assert.equal(
    normalize({ ...base, state: "open", draft: true, pull_request: {} }).status,
    "draft",
  );
  assert.equal(normalize(base).repository, "a/b");
});
