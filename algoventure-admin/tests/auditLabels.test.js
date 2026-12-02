import test from "node:test";
import assert from "node:assert/strict";
import { actionLabel } from "../src/features/admin/recordLabels.js";

test("audit codes keep friendly Vietnamese and English labels", () => {
  assert.equal(actionLabel("assignment.deliver"), "Giao bộ thử thách");
  assert.equal(actionLabel("assignment.deliver", (_vi, en) => en), "Deliver challenge set");
  assert.equal(actionLabel("classroom.lock", (_vi, en) => en), "Archive classroom");
  assert.equal(actionLabel("user.lock", (_vi, en) => en), "Lock account");
  assert.equal(actionLabel("user.deactivate", (_vi, en) => en), "Deactivate account");
  assert.equal(actionLabel("future_action.doThing", (_vi, en) => en), "Action: Future action do Thing");
  assert.equal(actionLabel("toString", (_vi, en) => en), "Action: To String");
  assert.equal(actionLabel("__proto__", (_vi, en) => en), "Action: Proto");
  assert.equal(actionLabel(null), "Thao tác: Chưa xác định");
});
