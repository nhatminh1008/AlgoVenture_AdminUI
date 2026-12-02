import test from "node:test";
import assert from "node:assert/strict";
import { lessonNameError } from "../src/features/admin/lessons/lessonValidation.js";

test("lesson names reject missing, whitespace-only and overlong values", () => {
  const en = (_vi, english) => english;
  for (const value of [undefined, null, "", " \t\r\n", "\u00a0 "]) {
    assert.equal(lessonNameError(value, en), "Enter a lesson name; spaces alone are not allowed.");
  }
  assert.equal(lessonNameError("A".repeat(101), en), "Lesson names must not exceed 100 characters.");
});

test("lesson names retain Vietnamese, punctuation and the existing 100-character limit", () => {
  for (const value of ["A", "A".repeat(100), "  Bài học Stack & Queue (2026)  "]) {
    assert.equal(lessonNameError(value), "");
  }
});
