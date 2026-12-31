import assert from "node:assert/strict";
import { test } from "node:test";
import { answerAction, mayAssign, mayManageClass, withAnswerVisibility, workActions, workPath, workPayload, actionStudents, scoreLabel } from "../src/features/instructor/workspace/assessmentPolicy.js";
import { listDepartures, updateMembership, setClassArchived, loadGradebook, performWorkAction, readNotice, listNotices } from "../src/features/instructor/workspace/assessmentService.js";
import { watchVisibleData } from "../src/shared/hooks/watchVisibleData.js";
import { buildClassIndex } from "../src/features/instructor/workspace/classIndex.js";

const room = { id: "a" };
const work = { kind: "quiz", id: "q1", status: "Active", recipientUserIds: ["al", "bea", "left"] };
const students = ["al", "bea", "cai"].map(userId => ({ userId }));
const future = { due: "2099-05-04", dueTime: "15:00" };

test("technical locks, archival and final exports have distinct powers", () => {
  const archived = { id: "b", archivedAt: "2027-03-01" };
  const locked = { id: "c", lockedAt: "2027-03-01" };
  const exported = { id: "d", exportedAt: "2027-03-01" };
  const state = buildClassIndex({ classes: [room, archived, locked, exported], students: [], assignments: [], quizzes: [] });
  assert.deepEqual(state.activeClasses, [room]);
  assert.ok(!mayManageClass(archived));
  assert.ok(!mayManageClass(locked));
  assert.ok(!mayAssign(exported));
  assert.ok(mayManageClass(exported));
  assert.ok(!mayAssign(null));
  const closed = { ...work, status: "Closed" };
  assert.deepEqual(workActions(archived, closed), []);
  assert.deepEqual(workActions(locked, work), []);
  assert.deepEqual(workActions(exported, work), []);
  for (const quiz of [{answersPublished: true}, {answersPublished: false}]) {
    const names = workActions(exported, closed, quiz);
    assert.ok(names.includes(quiz.answersPublished ? "withdraw" : "publish"));
    assert.ok(names.includes("cancel"));
    assert.ok(!names.some(action => ["extend","makeup","replacement","recipients"].includes(action)));
  }
});

test("manual close, restore, linked makeup and cancellation follow the server state", () => {
  assert.ok(!workActions(room, work).includes("close"));
  assert.ok(workActions(room, { ...work, canClose: true }).includes("close"));
  assert.ok(workActions(room, { ...work, status: "Closed" }).includes("makeup"));
  assert.ok(!workActions(room, { ...work, status: "Closed", parentId: "origin" }).includes("makeup"));
  assert.deepEqual(workActions(room, { ...work, status: "Canceled" }), []);
  assert.deepEqual(workActions(room, { ...work, status: "Canceled", archivedAt: "2026-02-03", parentId: "origin" }), []);
  assert.deepEqual(workActions(room, { ...work, status: "Closed", archivedAt: "2026-02-03" }), ["restore"]);
  assert.equal(workPath("a/b", "q?q1", "recipients"), "/instructor/classes/a%2Fb?tab=gradebook&workId=q%3Fq1&action=recipients");
});

test("closed quiz visibility is independent of archive and final export, never of cancellation or technical lock", () => {
  const archived = { ...room, archivedAt: "2028-04-01", exportedAt: "2028-03-31" };
  const closed = { ...work, status: "Closed", answersPublished: false };
  assert.deepEqual(workActions(archived, closed), ["publish"]);
  const item = { ...closed, archivedAt: "2028-04-01", answersPublished: true };
  assert.deepEqual(workActions(archived, item), ["withdraw"]);
  assert.deepEqual(workActions(room, item), ["withdraw", "restore"]);
  assert.deepEqual(workActions({ ...archived, lockedAt: "2028-04-02" }, item), []);
  assert.deepEqual(workActions(archived, { ...item, status: "Canceled" }), []);
  assert.deepEqual(workActions(archived, { ...item, kind: "practice" }), []);
  assert.deepEqual(workActions(archived, { ...work, status: "Published" }), []);
  assert.equal(answerAction({ ...work, status: "Closed" }), null);
});

test("PUT answer state immediately supersedes stale workspace data in either direction", () => {
  const quiz = { ...work, status: "Closed", answersPublished: false };
  const untouched = { ...quiz, id: "another" };
  const next = withAnswerVisibility([quiz, untouched], { id: quiz.id, answersPublished: true });
  assert.equal(quiz.answersPublished, false);
  assert.equal(next[1], untouched);
  assert.equal(answerAction(next[0], quiz), "withdraw");
  const withdrawn = withAnswerVisibility(next, { id: quiz.id, answersPublished: false });
  assert.equal(answerAction(withdrawn[0], next[0]), "publish");
  assert.equal(withdrawn[0].answersEverPublished, true);
  assert.equal(withdrawn[0].status, "Closed");
});

test("maintenance keeps the estimated return time in a failed workspace response", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    message: "Bảo trì", code: "MAINTENANCE", maintenance: { estimatedEndAt: "2030-10-01T01:15:00Z" },
  }, { status: 503 }));
  await assert.rejects(loadGradebook("a"), error => error.status === 503 && /08:15.*UTC\+7/.test(error.message));
});

test("extend, reassign and recover only the chosen current members", () => {
  assert.deepEqual(actionStudents(students, work, "recipients"), [students[2]]);
  const affected = students.map(row => ({ ...row, results: [{ id: work.id, incidentStatus: "CONFIRMED" }] }));
  for (const action of ["extend","makeup","replacement"]) {
    assert.deepEqual(actionStudents(affected, work, action), affected.slice(0,2));
    if (action !== "extend") assert.deepEqual(actionStudents(students, work, action), []);
    assert.throws(() => workPayload({ action, selected: [], reason: "Server incident", settings: future }));
  }
  assert.deepEqual(workPayload({ action: "extend", wholeClass: true, settings: future }), future);
  assert.deepEqual(workPayload({ action: "recipients", selected: ["cai"], settings: {} }), {recipientUserIds: ["cai"]});
  assert.throws(() => workPayload({ action: "extend", selected: ["al"], settings: {} }));
  assert.throws(() => workPayload({ action: "extend", selected: ["al"], settings: { due: "2020-01-01" } }));
  const values = { action: "makeup", selected: ["bea","al","bea"], settings: future, reason: "  Incident  " };
  assert.deepEqual(workPayload({ ...values, stages: { bubble: [3,1], selection: [] } }), {
    ...future, reason: "Incident", recipientUserIds: ["al","bea"], stages: { bubble: [1,3] },
  });
  assert.throws(() => workPayload({ ...values, stages: { bubble: [] } }));
  assert.deepEqual(workPayload({ ...values, quizTemplateId: "other" }), {
    ...future, reason: "Incident", recipientUserIds: ["al","bea"], quizTemplateId: "other",
  });
  assert.throws(() => workPayload({ ...values, settings: {} }));
  for (const action of ["replacement", "makeup", "close", "cancel"]) assert.throws(() => workPayload({ ...values, action, reason:"   " }));
});

test("blank grades differ from a scored zero and round only for display", () => {
  assert.equal(scoreLabel(null), "—");
  assert.equal(scoreLabel(undefined), "—");
  assert.equal(scoreLabel(0), "0");
  assert.equal(scoreLabel(100*2/3), "66,67");
  assert.equal(scoreLabel(100*2/3, "en-US"), "66.67");
});

test("class membership, reports, answer visibility and read receipts use scoped API routes", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/auth/csrf") return Response.json({ headerName: "X-CSRF", token: "fixture" });
    calls.push([path, options.method, options.body && JSON.parse(options.body)]);
    if (options.method !== "GET") assert.equal(options.headers["X-CSRF"], "fixture");
    return new Response(null, { status: 204 });
  });
  assert.throws(() => updateMembership("a","s",true," "));
  await updateMembership("a","s/1",true," reason ");
  await listDepartures("a");
  await updateMembership("a","other",false);
  await setClassArchived("a", true);
  await setClassArchived("a", false);
  await loadGradebook("a");
  await performWorkAction(work, "publish");
  await performWorkAction(work, "withdraw");
  await performWorkAction(work, "cancel", { reason: "Wrong quiz" });
  await listNotices();
  await readNotice("72");
  assert.deepEqual(calls, [
    ["/api/instructor/classes/a/members/s%2F1/remove","POST",{ reason:"reason" }],
    ["/api/instructor/classes/a/departures","GET",undefined],
    ["/api/instructor/classes/a/members/other/allow-return","POST",{}],
    ["/api/instructor/classes/a","DELETE",undefined],
    ["/api/instructor/classes/a/restore","POST",{}],
    ["/api/instructor/classes/a/gradebook","GET",undefined],
    ["/api/instructor/quizzes/q1/answers","PUT",{published:true}],
    ["/api/instructor/quizzes/q1/answers","PUT",{published:false}],
    ["/api/instructor/assignments/q1/cancel","POST",{reason:"Wrong quiz"}],
    ["/api/instructor/notices","GET",undefined],
    ["/api/instructor/notices/72/read","POST",{}],
  ]);
});

test("official progress counts only active root assignments, keeping makeup and partial work distinct", async () => {
  const { reportIndex, gradeRows, scoreDistribution, stageProgress, completionLabel, resultReason } =
    await import("../src/features/instructor/reports/gradeSummary.js");
  const practice = { id: "game", kind: "practice", status: "Closed", stages: { bubble: [1,3], selection: [2] }, recipientUserIds: ["al","bea","left"] };
  const child = { id: "makeup", status: "Closed", parentId: "game", recipientUserIds: ["al"] };
  const canceled = { id: "old", status: "Canceled" };
  const result = { id: "game", completed: true, score: 80, reason: "DEADLINE", passed: { bubble: [1,3], selection: [] } };
  const book = { works: [work,practice,child,canceled], students: [
    { userId:"al", results:[result, {id:"makeup",completed:true}, {id:"old",completed:true}, {id:"q1",completed:false}] },
    { userId:"bea", results:[{id:"game",completed:false,score:0}] },
    { userId:"cai", results:[] },
  ]};
  assert.deepEqual(gradeRows(book).map(row => [row.done,row.total]), [[1,2],[0,1],[0,0]]);
  assert.deepEqual(gradeRows(book, child).map(row => row.done), [1]);
  const practiceRows = gradeRows(book, practice);
  assert.equal(practiceRows.length, 2);
  assert.deepEqual(scoreDistribution(practiceRows), { average:40, measured:2, bins:[1,0,0,0,1] });
  assert.deepEqual(stageProgress(practice,result), { completed:1, lessons:2, passed:2, total:3 });
  assert.equal(completionLabel(0,0), "—");
  assert.equal(completionLabel(27,30), "27/30 · 90%");
  const bind = reportIndex(book,[{ id:"new",userId:"al" }]);
  assert.equal(bind("new",{ id:"game" }).officialScore, 80);
  assert.equal(bind("different",{ id:"game" }).officialScore, undefined);
  assert.equal(resultReason("DEVICE_CHANGED"), "Tự nộp do đổi thiết bị");
  assert.equal(resultReason("DEVICE_CHANGED", undefined, true), "Tự nộp do đổi thiết bị · Đã nộp, mất dữ liệu điểm");
  assert.equal(resultReason("MISSING_SCORE", undefined, true), "Đã nộp, mất dữ liệu điểm");
  assert.equal(resultReason("Lỗi đề"), "Lỗi đề");
});

test("gradebook polling reads only once, stops while hidden and ignores late results after cleanup", async t => {
  const target = new EventTarget();
  target.document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let timer;
  target.setTimeout = (callback, delay) => {
    assert.equal(delay, 30_000);
    assert.equal(timer, undefined);
    return timer = callback;
  };
  target.clearTimeout = () => { timer = undefined; };
  const calls = [];
  const gates = [];
  t.mock.method(globalThis, "fetch", (path, options) => {
    calls.push([path, options.method]);
    return new Promise(resolve => gates.push(() => resolve(Response.json({ classId:"a", works:[] }))));
  });
  const get = () => loadGradebook("a");
  const hidden = value => {
    target.document.visibilityState = value ? "hidden" : "visible";
    target.document.dispatchEvent(new Event("visibilitychange"));
  };
  const focus = () => target.dispatchEvent(new Event("focus"));
  watchVisibleData(get, { poll:true, paused:true }, target);
  focus();
  assert.equal(timer, undefined);
  assert.deepEqual(calls, []);
  const close = watchVisibleData(get, { poll:true }, target);
  assert.equal(typeof timer, "function");
  hidden(true);
  focus();
  assert.equal(timer, undefined);
  assert.deepEqual(calls, []);
  hidden(false);
  focus();
  assert.deepEqual(calls, [["/api/instructor/classes/a/gradebook","GET"]]);
  gates.shift()();
  await new Promise(resolve => setImmediate(resolve));
  const pending = timer();
  focus();
  close();
  gates.shift()();
  await pending;
  focus();
  assert.equal(timer, undefined);
  assert.deepEqual(calls, Array(2).fill(["/api/instructor/classes/a/gradebook","GET"]));
  const inactive = watchVisibleData(get, { poll:false }, target);
  assert.equal(timer, undefined);
  inactive();
});
