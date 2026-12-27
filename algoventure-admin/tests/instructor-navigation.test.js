import assert from "node:assert/strict";
import { test } from "node:test";
import { studentDetailsPath } from "../src/features/instructor/reports/progressService.js";
import { workOptions } from "../src/features/instructor/reports/workOptions.js";
import {
  instructorActivePath, instructorBack, instructorChildState, instructorDestination, instructorParent, progressResultsPath,
} from "../src/features/instructor/workspace/useInstructorNavigation.js";

const classroom = "/instructor/classes/class-1";
const student = `${classroom}/students/student-1`;
const assignment = `${student}/assignments/assignment-1`;
const quiz = `${student}/quizzes/quiz-1`;
const progress = "/instructor/progress";
const classes = "/instructor/classes";

test("student details keep the selected quiz visible even if the learner has not submitted it", () => {
  const learner = { classId: "class-1", id: "student-1" };
  const search = "tab=quizzes&workId=quiz-A&q=An";
  const selected = new URL(studentDetailsPath(learner, "quizzes", "quiz-A", search, true), "http://test.local");
  assert.equal(selected.pathname, student);
  assert.equal(selected.searchParams.get("quizId"), "quiz-A");
  assert.equal(selected.searchParams.get("progressSearch"), search);
  assert.equal(selected.searchParams.has("filter"), false);
  assert.match(studentDetailsPath(learner, "quizzes", "", "", true), /filter=submitted/);
  assert.doesNotMatch(studentDetailsPath(learner, "assignments", "", "", true), /filter=/);
});

test("quiz delivery numbers follow creation times, including when a later ID sorts first", () => {
  const base = { classId: "a", title: "Arrays", due: "2027-01-01" };
  const names = new Map([["a", "A"]]);
  const first = { ...base, id: "f", createdAt: "2026-12-01T14:00:00+07:00" };
  const second = { ...base, id: "b", createdAt: "2026-12-01T08:00:00Z" };
  const third = { ...base, id: "a", createdAt: "2026-12-03T08:00:00Z" };
  assert.deepEqual(workOptions([second, first], names).map(o => o.occurrence), [2, 1]);
  assert.deepEqual(workOptions([second, first, third], names).map(o => o.occurrence), [2, 1, 3]);
  const tied = workOptions([first, { ...first, id: "e", createdAt: "2026-12-01T07:00:00Z" }], names);
  assert.deepEqual(tied.map(o => o.deliveryId), ["f", "e"]);
  assert.ok(tied.every(o => !o.occurrence));
});

test("deliveries without timestamps are distinguished by stable IDs, even on prefix collision", () => {
  const base = { classId: "a", title: "Arrays", due: "2027-01-01" };
  const ids = ["12345678-f", "12345678-b"];
  const options = workOptions(ids.map(id => ({ ...base, id })), new Map());
  assert.deepEqual(options.map(o => o.deliveryId), ids);
  assert.ok(options.every(o => !o.occurrence));
});

test("class and quiz management links open results in learning progress with a scoped route fallback", () => {
  const assignmentResults = progressResultsPath("class-1", "assignments", "delivery-1");
  const quizResults = progressResultsPath("class-1", "quizzes", "quiz-1");
  assert.equal(instructorDestination(assignmentResults, classes), assignmentResults);
  assert.equal(instructorDestination(quizResults, "/instructor/quizzes"), quizResults);
  assert.equal(assignmentResults, `${progress}?classId=class-1&tab=assignments&workId=delivery-1`);
  assert.equal(quizResults, `${progress}?classId=class-1&tab=quizzes&workId=quiz-1`);
  const quizSearch = new URL(quizResults, "http://test.local").search;
  assert.equal(instructorActivePath(progress, quizSearch + "&from=quizzes"), progress);
  assert.equal(instructorParent(`${progress}/classes/class-1/assignments/delivery-1`), `${progress}?tab=assignments&classId=class-1`);
  assert.equal(progressResultsPath("class-1", "quizzes", "quiz-1", "?resultsPage=2&q=student%40"),
    `${quizResults}&studentPage=2&q=student%40`);

  const roster = { pathname: classroom, search: "?tab=quizzes&quizPage=1", hash: "", key: "list" };
  const report = { pathname: progress, search: quizSearch, state: instructorChildState(roster, 2) };
  assert.deepEqual(instructorBack(report, 3), { to: classroom + roster.search, delta: -1, key: "list" });
});

test("a student detail link can restore the board filters without browser state", () => {
  const query = "tab=quizzes&workId=quiz-1&q=hoa%40&studentPage=1";
  const to = `${student}?${new URLSearchParams({ progressSearch: query, tab: "quizzes", quizId: "quiz-1" })}`;
  const url = new URL(instructorDestination(to, classes), "http://test.local");
  assert.equal(instructorActivePath(url.pathname, url.search), progress);
  assert.equal(instructorParent(url.pathname, url.search), `${progress}?${query}`);
});

test("detail links preserve the section in the URL and derive it without browser state", () => {
  assert.equal(instructorDestination(`${student}?filter=overdue`, progress), `${student}?filter=overdue&from=progress`);
  assert.equal(instructorDestination(assignment, classes), assignment);
  assert.equal(instructorActivePath(assignment, "?from=progress"), progress);
  assert.equal(instructorActivePath(assignment, "?from=invalid"), classes);
  assert.equal(instructorActivePath(assignment, "?from=analytics"), classes);
  assert.equal(instructorActivePath("/instructor/missing"), null);
});

test("direct links use route parents, including the student's quiz tab", () => {
  assert.equal(instructorParent(assignment), `${student}?tab=assignments`);
  assert.equal(instructorParent(assignment, "?from=progress"), `${student}?tab=assignments&from=progress`);
  assert.equal(instructorParent(quiz, "?from=progress"), `${student}?tab=quizzes&from=progress`);
  assert.equal(instructorParent(quiz, "?attemptPage=2&attemptId=123&answers=review"), `${quiz}?attemptPage=2`);
  assert.equal(instructorParent(student, "?from=progress"), `${progress}?classId=class-1`);
  assert.equal(instructorParent(student), `${classroom}?tab=students`);
  assert.equal(instructorParent(progress, "?classId=class-1"), null);
  assert.equal(instructorParent(progress, "?classId=class-1&from=classes"), `${classroom}?tab=students`);
  assert.equal(instructorParent(`${assignment}/lessons/insertion/attempts`), assignment);
});

test("a direct supplemental assignment link returns to the same quiz", () => {
  const detail = `${classroom}/quizzes/quiz-1`;
  assert.equal(instructorParent(detail, "?tab=recipients"), detail);
  assert.equal(instructorParent(detail, "?tab=recipients&from=quizzes"), detail + "?from=quizzes");
});

test("Back uses the immediately preceding entry and retains its URL after same-screen changes", () => {
  const list = { pathname: progress, search: "?classId=class-1&q=student&studentPage=1", key: "list", hash: "" };
  const details = { pathname: student, search: "?tab=quizzes&from=progress", state: instructorChildState(list, 5) };
  assert.deepEqual(instructorBack(details, 6), { to: progress + list.search, delta: -1, key: "list" });
  assert.deepEqual(instructorBack(details, 0), { to: `${progress}?classId=class-1` });
  assert.deepEqual(instructorBack({ ...details, state: null }, 6), { to: `${progress}?classId=class-1` });
});

test("successful delivery can close both wizard steps and direct entry uses the class tab", () => {
  const list = { pathname: classroom, search: "?tab=assignments&setsPage=2", key: "list", hash: "" };
  const select = { pathname: `${classroom}/assign`, search: "?q=sort", key: "select", hash: "", state: instructorChildState(list, 5) };
  const recipients = { pathname: select.pathname, search: "?q=sort&template=1", state: instructorChildState(select, 6) };
  assert.deepEqual(instructorBack(recipients, 7), { to: select.pathname + select.search, delta: -1, key: "select" });
  assert.deepEqual(instructorBack(recipients, 7, 2), { to: classroom + list.search, delta: -2, key: "list" });
  const directSelection = { ...select, state: null };
  const directRecipients = { ...recipients, state: instructorChildState(directSelection, 6) };
  assert.deepEqual(instructorBack(directRecipients, 7, 2), { to: `${classroom}?tab=assignments`, replaceAfter: -1 });
  assert.deepEqual(instructorBack({ ...recipients, state: null }, 0, 2), { to: `${classroom}?tab=assignments` });
});
