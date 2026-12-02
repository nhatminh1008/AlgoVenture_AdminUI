import assert from "node:assert/strict";
import test from "node:test";
import { challengeDeadlineStatus } from "../src/features/instructor/workspace/classroomWorkPolicy.js";

const due = "2026-12-02";
const noon = Date.parse("2026-12-02T05:00:00Z");
const midnight = Date.parse("2026-12-02T17:00:00Z");

test("missing and invalid dates are attributed to the date field", () => {
  assert.deepEqual(challengeDeadlineStatus({ due: "" }, noon), { field: "due", reason: "required" });
  assert.deepEqual(challengeDeadlineStatus({ due: "invalid" }, noon), { field: "due", reason: "invalidDate" });
});

test("a past date is invalid with or without a time", () => {
  for (const dueTime of ["", "23:59"]) {
    assert.deepEqual(challengeDeadlineStatus({ due: "2026-12-01", dueTime }, noon),
      { field: "due", reason: "pastDate" });
  }
});

test("an explicit time expires at the selected minute in UTC+7", () => {
  assert.deepEqual(challengeDeadlineStatus({ due, dueTime: "12:00" }, noon - 1), { recheckAt: noon });
  for (const dueTime of ["11:59", "12:00"]) {
    assert.deepEqual(challengeDeadlineStatus({ due, dueTime }, noon),
      { field: "dueTime", reason: "pastTime", recheckAt: midnight });
  }
  assert.deepEqual(challengeDeadlineStatus({ due, dueTime: "12:01" }, noon), { recheckAt: noon + 60_000 });
  assert.deepEqual(challengeDeadlineStatus({ due: "2026-12-03", dueTime: "00:00" }, noon), { recheckAt: midnight });
});

test("an omitted time expires at the next midnight in UTC+7", () => {
  assert.deepEqual(challengeDeadlineStatus({ due }, midnight - 1), { recheckAt: midnight });
  assert.deepEqual(challengeDeadlineStatus({ due }, midnight), { field: "due", reason: "pastDate" });
  assert.deepEqual(challengeDeadlineStatus({ due, dueTime: "12:00" }, midnight), { field: "due", reason: "pastDate" });
});

test("an invalid time is attributed to the time field", () => {
  assert.deepEqual(challengeDeadlineStatus({ due, dueTime: "25:15" }, noon),
    { field: "dueTime", reason: "invalidTime", recheckAt: midnight });
});
