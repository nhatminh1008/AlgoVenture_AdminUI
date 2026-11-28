import assert from "node:assert/strict";
import { test } from "node:test";
import { startingOrderError, startingOrderFieldErrors } from "../src/shared/curriculum/sortOrder.js";

test("sorting challenge starting values require an inversion in the selected direction", () => {
  assert.match(startingOrderError([1, 2, 2, 4], "ascending"), /tăng dần/);
  assert.equal(startingOrderError([1, 2, 2, 4], "descending"), "");
  assert.match(startingOrderError([4, 2, 2, 1], "descending"), /giảm dần/);
  assert.equal(startingOrderError([4, 2, 2, 1], "ascending"), "");
  for (const direction of ["ascending", "descending", "random"]) {
    assert.ok(startingOrderError([2, 2, 2], direction));
    assert.equal(startingOrderError([3, 1, 2], direction), "");
    assert.equal(startingOrderError(undefined, direction), "");
  }
  assert.ok(startingOrderError([1, 2, 3], "random"));
  assert.ok(startingOrderError([3, 2, 1], "random"));
});

test("delivery errors identify only the relevant sorting fields", () => {
  const fields = { "algorithmConfigs.bubble.input": "error", "algorithmConfigs.stack-push.input": "other", title: "other" };
  assert.deepEqual(startingOrderFieldErrors(fields), { bubble: "error" });
});
