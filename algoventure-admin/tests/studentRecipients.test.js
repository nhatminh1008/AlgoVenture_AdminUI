import test from "node:test";
import assert from "node:assert/strict";
import { eligibleStudentIds, selectedStudentIds } from "../src/features/instructor/workspace/studentRecipients.js";

const students = [{ id: "enrollment-1", userId: "a" }, { id: "enrollment-2", userId: "b" }];

test("a new assignment selects every eligible student, while an explicit empty selection stays empty", () => {
  const eligible = eligibleStudentIds(students);
  assert.deepEqual(selectedStudentIds(eligible, null), ["a", "b"]);
  assert.deepEqual(selectedStudentIds(eligible, []), []);
  assert.deepEqual(selectedStudentIds(eligible, ["a"]), ["a"]);
});

test("refreshing enrollment does not silently add someone to an instructor's explicit selection", () => {
  const eligible = eligibleStudentIds([students[0], { id: "enrollment-3", userId: "c" }]);
  assert.deepEqual(selectedStudentIds(eligible, ["a", "b"]), ["a"]);
});

test("a previously assigned challenge recipient is omitted and a classroom with none has no selection", () => {
  const eligible = eligibleStudentIds(students, ["a"]);
  assert.deepEqual(selectedStudentIds(eligible, null), ["b"]);
  assert.deepEqual(selectedStudentIds(eligible, ["a", "b"]), ["b"]);
  assert.deepEqual(selectedStudentIds(eligibleStudentIds([]), null), []);
});
