import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { actionStudents, workActions, workPayload } from "../src/features/instructor/workspace/assessmentPolicy.js";
import { performWorkAction } from "../src/features/instructor/workspace/assessmentService.js";
import {
  actionSnapshot, affectedWorks, canSetIncident, incidentIssues, missingPrerequisite, recoveryGroups, requiredDeadlineAt,
  sameQuizContent,
} from "../src/features/instructor/workspace/recoveryPolicy.js";
import { archiveChecklist } from "../src/features/instructor/classrooms/archiveChecklist.js";
import { resultReason } from "../src/features/instructor/reports/gradeSummary.js";

const work = { id: "w1", title: "Triển khai", status: "Active", kind: "practice", stages: { bubble: [1, 3], select: [2] },
  dueAt: "2020-01-01T17:00:00Z", recipientUserIds: ["A", "B", "C"] };
const closed = { ...work, status: "Closed" };
const makeup = { ...work, id: "w2", parentId: work.id, recipientUserIds: ["A"], stages: { bubble: [3] } };
const student = (userId, result = {}) => ({ userId, name: userId, results: [{ id: work.id, ...result }] });
const confirmed = { incidentStatus: "CONFIRMED", incidentStages: { bubble: [1, 3] } };

test("only confirmed recipients are eligible, excluding existing grants and other open makeups", () => {
  const rows = [student("A", confirmed), student("B", confirmed),
    student("C", { incidentStatus: "VERIFYING" }), student("D", confirmed)];
  assert.deepEqual(actionStudents(rows, closed, "makeup", [closed, makeup]), [rows[1]]);
  assert.deepEqual(actionStudents(rows, closed, "makeup", [{ ...makeup, status: "Canceled" }]), rows.slice(0, 2));
  assert.deepEqual(actionStudents(rows, work, "replacement"), rows.slice(0, 2));
  rows[0].results[0].replacement = true;
  assert.deepEqual(actionStudents(rows, work, "replacement"), [rows[1]]);
  assert.deepEqual(actionStudents(rows, makeup, "recipients"), []);
  assert.ok(!workActions({}, makeup).includes("recipients"));
  assert.ok(!workActions({}, { ...makeup, status: "Closed" }).includes("makeup"));
  assert.ok(workActions({}, closed).includes("incident"));
  assert.ok(!workActions({ exportedAt: "2029-03-01" }, closed).includes("incident"));
});

test("a new confirmed incident can replace an expired unused grant but never an active personal grant", () => {
  const expired = { ...confirmed, replacement: true, canPlay: false, dueAt: work.dueAt };
  const future = "2099-03-01T00:00:00Z";
  const rows = [student("A", expired), student("B", { ...expired, dueAt: future }), student("C", { ...expired, canPlay: true })];
  for (const kind of ["quiz", "practice"]) {
    const assessment = { ...work, kind };
    const selected = actionStudents(rows, assessment, "replacement");
    assert.deepEqual(selected, [rows[0]]);
    const requiredAt = requiredDeadlineAt("replacement", assessment, selected);
    const request = { action: "replacement", reason: "Lỗi mới", selected: ["A"], requiredAt };
    assert.throws(() => workPayload({ ...request, settings: {} }), /tương lai/);
    assert.equal(workPayload({ ...request, settings: { due: "2099-04-01" } }).due, "2099-04-01");
  }
  assert.deepEqual(actionStudents([student("A", { ...expired, incidentStatus: "RESOLVED" })], work, "replacement"), []);
});

test("a confirmed game incident can add new cells while a different grant remains active", () => {
  const row = student("A", { ...confirmed, replacement: true, replacementStages: { select: [2] }, canPlay: true });
  const result = row.results[0];
  assert.deepEqual(actionStudents([row], work, "replacement"), [row]);
  assert.deepEqual(actionStudents([row], { ...work, kind: "quiz" }, "replacement"), []);
  const before = actionSnapshot(work, [work], [row], "replacement", ["A"]);
  result.replacementStages = { bubble: [1] };
  assert.deepEqual(actionStudents([row], work, "replacement"), []);
  assert.notEqual(actionSnapshot(work, [work], [row], "replacement", ["A"]), before);
  result.incidentStages = { bubble: [3] };
  assert.deepEqual(actionStudents([row], work, "replacement"), [row]);
  result.replacementStages = {};
  assert.deepEqual(actionStudents([row], work, "replacement"), []);
});

test("a pending makeup blocks recovery on its parent, leaving only the affected delivery for review", () => {
  const result = { ...confirmed, missingScore: true, verifyingMakeupId: makeup.id };
  const row = student("A", result);
  assert.deepEqual(actionStudents([row], closed, "makeup"), []);
  for (const next of ["VERIFYING", "CONFIRMED", "FINAL_LOSS", "RESOLVED"])
    assert.equal(canSetIncident(closed, result, next), false);
  const before = actionSnapshot(closed, [closed], [row], "incident", ["A"]);
  delete row.results[0].verifyingMakeupId;
  assert.notEqual(actionSnapshot(closed, [closed], [row], "incident", ["A"]), before);
});

test("incident outcomes require review and the original work must be closed before final loss", () => {
  const verifying = { incidentStatus: "VERIFYING" };
  assert.ok(canSetIncident(work, {}, "VERIFYING"));
  assert.ok(canSetIncident(work, verifying, "CONFIRMED"));
  assert.ok(canSetIncident(closed, confirmed, "FINAL_LOSS"));
  assert.ok(canSetIncident(work, confirmed, "RESOLVED"));
  assert.ok(canSetIncident(closed, { incidentStatus: "RESOLVED" }, "VERIFYING"));
  assert.ok(!canSetIncident(work, confirmed, "FINAL_LOSS"));
  assert.ok(!canSetIncident(closed, { ...confirmed, completed: true }, "FINAL_LOSS"));
  assert.ok(!canSetIncident(closed, { ...confirmed, missingScore: true }, "RESOLVED"));
  assert.ok(!canSetIncident(closed, {}, "CONFIRMED"));
  assert.ok(!canSetIncident(closed, verifying, "FINAL_LOSS"));
  assert.ok(!canSetIncident({ ...work, status: "Canceled" }, {}, "VERIFYING"));
});

test("incident requests carry a reason and confirmed stages, with no accidental deadline or retake", async t => {
  const base = { action: "incident", selected: ["A"], reason: "  Lỗi máy chủ  ", settings: { due: "2040-01-01" } };
  assert.throws(() => workPayload({ ...base, status: "INVALID" }));
  assert.throws(() => workPayload({ ...base, status: "VERIFYING", reason: " " }));
  assert.throws(() => workPayload({ ...base, status: "CONFIRMED", stages: {} }));
  assert.deepEqual(workPayload({ ...base, status: "VERIFYING", stages: work.stages }),
    { status: "VERIFYING", recipientUserIds: ["A"], reason: "Lỗi máy chủ" });
  const body = workPayload({ ...base, status: "CONFIRMED", stages: { bubble: [3, 1] } });
  assert.deepEqual(body, { status: "CONFIRMED", recipientUserIds: ["A"], reason: "Lỗi máy chủ", stages: { bubble: [1, 3] } });
  let called = false;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "/api/auth/csrf") return Response.json({ headerName: "X-CSRF", token: "t" });
    called = true;
    assert.equal(url, "/api/instructor/assignments/w1/incident");
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(init.body), body);
    return new Response(null, { status: 204 });
  });
  await performWorkAction(work, "incident", body);
  assert.ok(called);
});

test("makeups preserve the original prerequisite chain and keep independent algorithms separate", () => {
  const rows = [student("A", confirmed)];
  assert.deepEqual(missingPrerequisite(makeup, [work, makeup], rows, makeup.stages), { name: "A", lesson: "bubble", stage: 1 });
  assert.equal(missingPrerequisite(work, [work], rows, confirmed.incidentStages), null);
  assert.equal(missingPrerequisite(work, [work], rows, { select: [2] }), null);
  assert.equal(missingPrerequisite({ ...work, stages: { bubble: [3] } }, [], rows, { bubble: [3] }), null);
  rows[0].results[0].passed = { bubble: [1] };
  assert.equal(missingPrerequisite(makeup, [work, makeup], rows, makeup.stages), null);
  const groups = recoveryGroups(work, [rows[0], student("B", { incidentStages: { bubble: [3, 1] } }),
    student("C", { incidentStages: { select: [2] } })]);
  assert.deepEqual(groups.map(group => group.students.map(row => row.userId)), [["A", "B"], ["C"]]);
});

test("pending issues block archive and export even after closure, final loss and canceled work do not", () => {
  const book = { works: [closed], students: [student("A", { incidentStatus: "VERIFYING" }), student("B", confirmed),
    student("C", { incidentStatus: "FINAL_LOSS" })],
    archiveBlockers: ["“Triển khai” (#w1) · A · Sự cố đang xác minh.", "“Triển khai” (#w1) · B · Cần xử lý sự cố đã xác nhận."] };
  assert.equal(incidentIssues(book).length, 2);
  assert.deepEqual(archiveChecklist(book).map(issue => issue.id), ["w1", "w1"]);
  assert.equal(incidentIssues({ ...book, works: [{ ...closed, status: "Canceled" }] }).length, 0);
  assert.equal(resultReason("VERIFYING", undefined, true), "Đang xác minh sự cố");
  assert.equal(resultReason("LOST_RESULT", undefined, true), "Mất kết quả, không khôi phục được");
});

test("a published quiz cannot return as a shuffled copy with different identifiers", () => {
  const question = (id, prompt, choices) => ({ id, prompt, options: choices.map((text, i) => ({ id: id + i, text })) });
  const source = { questions: [question("a", "Đếm số", ["Bốn", "Năm"]), question("b", "2+2", ["3", "4"])] };
  const copy = { questions: [question("x", "2+2", ["4", "3"]), question("y", "ĐẾM   SỐ ".normalize("NFD"), ["Năm", "Bốn"])] };
  assert.ok(sameQuizContent(source, copy));
  copy.questions[0].prompt = "3+1";
  assert.ok(!sameQuizContent(source, copy));
});

test("replacement expiry uses the earliest selected personal cutoff even if the class deadline differs", () => {
  const future = "2099-01-02T03:00:00Z";
  const rows = [student("A", { dueAt: future }), student("B", { dueAt: "2025-01-01T17:00:00Z" })];
  const input = { action: "replacement", reason: "Sự cố", settings: {}, selected: ["A"] };
  const one = requiredDeadlineAt("replacement", work, [rows[0]]);
  assert.equal(one, Date.parse(future));
  assert.equal(requiredDeadlineAt("recipients", work, rows), Date.parse(work.dueAt));
  assert.deepEqual(workPayload({ ...input, requiredAt: one }), { reason: "Sự cố", recipientUserIds: ["A"] });
  const both = requiredDeadlineAt("replacement", { ...work, dueAt: future }, rows);
  assert.equal(both, Date.parse(rows[1].results[0].dueAt));
  assert.throws(() => workPayload({ ...input, selected: ["A", "B"], requiredAt: both }));
  assert.throws(() => workPayload({ ...input, requiredAt: Date.now() }));
  assert.equal(workPayload({ ...input, requiredAt: both, settings: { due: "2099-02-01" } }).due, "2099-02-01");
});

test("cancel previews include live makeups and detect concurrent changes before confirming", () => {
  const canceled = { ...makeup, id: "old", status: "Canceled" };
  const unrelated = { ...work, id: "another" };
  const works = [work, makeup, canceled, unrelated];
  assert.deepEqual(affectedWorks(work, works, "cancel"), [work, makeup]);
  assert.deepEqual(affectedWorks(work, works, "close"), [work]);
  assert.deepEqual(affectedWorks(makeup, works, "cancel"), [makeup]);
  const snapshot = () => actionSnapshot(work, works, [], "cancel", []);
  const before = snapshot();
  unrelated.runningAttemptCount = 2;
  assert.equal(snapshot(), before);
  makeup.runningAttemptCount = 1;
  assert.notEqual(snapshot(), before);
  delete makeup.runningAttemptCount;
});

test("the quiz attempt list and answer details show zero with the cancellation reason, even for a full-score receipt", async t => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true } });
  t.after(() => server.close());
  const { AttemptScore } = await server.ssrLoadModule("/src/features/instructor/reports/StudentQuizHistoryPage.jsx");
  const render = (quiz, attempt) => renderToStaticMarkup(h(AttemptScore, { quiz, attempt }));
  const receipt = { earnedPoints: 1, maxPoints: 1 };
  const canceled = render({ canceled: true, officialScore: 0, reason: "Đề lỗi" }, receipt);
  assert.match(canceled, />0 \/ 100</);
  assert.match(canceled, /Đã hủy \(Đề lỗi\)/);
  assert.doesNotMatch(canceled, /100 \/ 100/);
  assert.match(render({ officialScore: 100 }, { earnedPoints: 1, maxPoints: 2 }), /50 \/ 100/);
  assert.match(render({}, { score: 85, earnedPoints: null, maxPoints: null }), /85 \/ 100/);
  assert.match(render({ officialScore: 95 }, { score: 100 * 2 / 3, earnedPoints: 0, maxPoints: 3 }), /66,67 \/ 100/);
  assert.match(render({ officialScore: 95 }, { score: null, earnedPoints: 0, maxPoints: 3 }), /—/);
});
