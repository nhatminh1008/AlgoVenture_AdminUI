import assert from "node:assert/strict";
import test from "node:test";
import { classroomDeadlineStatus } from "../src/features/instructor/workspace/classroomWorkPolicy.js";

const due = "2026-12-02";
const noon = Date.parse("2026-12-02T05:00:00Z");
const midnight = Date.parse("2026-12-02T17:00:00Z");

test("missing and invalid dates are attributed to the date field", () => {
  assert.deepEqual(classroomDeadlineStatus({ due: "" }, noon), { field: "due", reason: "required" });
  assert.deepEqual(classroomDeadlineStatus({ due: "invalid" }, noon), { field: "due", reason: "invalidDate" });
});

test("a supplemental delivery can retain its current deadline, but new quizzes require a calendar date", () => {
  assert.deepEqual(classroomDeadlineStatus({ due: "" }, noon), { field: "due", reason: "required" });
  assert.equal(classroomDeadlineStatus({ due: "2028-02-31" }, noon).reason, "invalidDate");
  const optional = { required: false };
  assert.deepEqual(classroomDeadlineStatus({ due: "", dueTime: "" }, noon, optional), {});
  assert.deepEqual(classroomDeadlineStatus({ due: "", dueTime: "23:57" }, noon, optional),
    { field: "due", reason: "dateBeforeTime" });
  assert.deepEqual(classroomDeadlineStatus({ due: "2026-12-01", dueTime: "23:57" }, noon, optional),
    { field: "due", reason: "pastDate" });
  assert.deepEqual(classroomDeadlineStatus({ due, dueTime: "12:00" }, noon, optional),
    { field: "dueTime", reason: "pastTime", recheckAt: midnight });
  assert.deepEqual(classroomDeadlineStatus({ due, dueTime: "" }, noon, optional), { recheckAt: midnight });
});

test("a past date is invalid with or without a time", () => {
  for (const dueTime of ["", "23:59"]) {
    assert.deepEqual(classroomDeadlineStatus({ due: "2026-12-01", dueTime }, noon),
      { field: "due", reason: "pastDate" });
  }
});

test("an explicit time expires at the selected minute in UTC+7", () => {
  assert.deepEqual(classroomDeadlineStatus({ due, dueTime: "12:00" }, noon - 1), { recheckAt: noon });
  for (const dueTime of ["11:59", "12:00"]) {
    assert.deepEqual(classroomDeadlineStatus({ due, dueTime }, noon),
      { field: "dueTime", reason: "pastTime", recheckAt: midnight });
  }
  assert.deepEqual(classroomDeadlineStatus({ due, dueTime: "12:01" }, noon), { recheckAt: noon + 60_000 });
  assert.deepEqual(classroomDeadlineStatus({ due: "2026-12-03", dueTime: "00:00" }, noon), { recheckAt: midnight });
});

test("an omitted time expires at the next midnight in UTC+7", () => {
  assert.deepEqual(classroomDeadlineStatus({ due }, midnight - 1), { recheckAt: midnight });
  assert.deepEqual(classroomDeadlineStatus({ due }, midnight), { field: "due", reason: "pastDate" });
  assert.deepEqual(classroomDeadlineStatus({ due, dueTime: "12:00" }, midnight), { field: "due", reason: "pastDate" });
});

test("an invalid time is attributed to the time field", () => {
  assert.deepEqual(classroomDeadlineStatus({ due, dueTime: "25:15" }, noon),
    { field: "dueTime", reason: "invalidTime", recheckAt: midnight });
});
