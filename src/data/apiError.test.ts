import { test } from "node:test";
import assert from "node:assert/strict";
import { gardenErrorMessage } from "./apiError";

test("garden errors display strings and nested messages without object coercion", () => {
  assert.equal(gardenErrorMessage("Rate limit reached"), "Rate limit reached");
  assert.equal(gardenErrorMessage({ message: "API unavailable" }), "API unavailable");
  for (const error of [null, undefined, {}, { message: {} }, ""]) {
    assert.equal(gardenErrorMessage(error), "Could not load your garden. Please try again shortly.");
  }
});
