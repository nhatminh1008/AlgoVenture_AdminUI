import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";
import { gradeExplanation, practiceItems, reportIndex } from "../src/features/instructor/reports/gradeSummary.js";
import { getPracticeStatistics, loadProgressWithGrades } from "../src/features/instructor/reports/progressService.js";

const student = { enrollmentId: "new", userId: "learner", name: "An", email: "a@example.test" };
const roster = [{ id: "old", userId: student.userId, classId: "c" }];
const root = { id: "game", title: "Sorting", status: "Closed", kind: "practice",
  stages: { bubble: [1, 3], selection: [2] }, recipientUserIds: ["learner"] };
const rootGrade = { id: "game", score: 80, completed: true, passed: root.stages, best: { bubble: { 1: 80, 3: 100 }, selection: { 2: 70 } } };
const child = { ...root, id: "child", parentId: root.id, title: "Makeup", stages: { bubble: [3] } };
const childGrade = { id: child.id, score: 100, completed: true, passed: child.stages, best: { bubble: { 3: 100 } } };
const details = [{ lessonId: "bubble", score: 800, status: "GRADED" }, { lessonId: "selection", score: 700, status: "COMPLETED" }];
const book = { classId: "c", students: [{ userId: student.userId, results: [rootGrade, childGrade] }], works: [root, child] };

test("algorithm means use scoped official stages, never a raw latest score or a legacy completion", () => {
  const items = practiceItems(root, rootGrade, details);
  assert.deepEqual(items.map(item => item.score), [90, 70]);
  const makeup = practiceItems(child, childGrade, details);
  assert.equal(makeup.length, 1);
  assert.deepEqual(makeup[0].stages, [{ stage: 3, score: 100, passed: true }]);
  const partial = { passed: { bubble: [1] }, best: { bubble: { 1: 80 } } };
  const pending = practiceItems(root, partial, details);
  assert.deepEqual(pending.map(item => item.score), [null, null]);
  assert.ok(pending.every(item => item.status !== "COMPLETED"));
  const final = practiceItems(root, { ...partial, completed: true, score: 20 }, details);
  assert.deepEqual(final.map(item => item.score), [40, 0]);
  const missing = practiceItems(root, { ...partial, completed: true, missingScore: true, score: null }, details);
  assert.equal(missing[0].stages[0].score, 80);
  assert.equal(missing[0].score, null);
  const lost = { ...rootGrade, best: partial.best, score: null, incidentStatus: "VERIFYING" };
  assert.equal(practiceItems(root, lost, details)[0].score, null);
  assert.equal(practiceItems(root, { ...lost, incidentStatus: "FINAL_LOSS", score:20 }, details)[0].score, 40);
  assert.equal(practiceItems(root, { score:0, completed:false, reason:"NOT_STARTED" })[0].score, 0);
  assert.deepEqual(practiceItems({ ...root, status: "Canceled" }, rootGrade, details).map(item => item.score), [0, 0]);
});

test("automatic zero shows both the submission method and cause, with a single incident notice", () => {
  const auto = { reason: "DEVICE_CHANGED", quizOutcome: "BLANK_PAPER" };
  assert.equal(gradeExplanation(auto), "Tự nộp do đổi thiết bị\nNộp trắng");
  assert.equal(gradeExplanation({ ...auto, quizOutcome: "NO_CORRECT_ANSWER" }), "Tự nộp do đổi thiết bị\nKhông có câu nào đúng đủ");
  assert.equal(gradeExplanation({ ...auto, reason: "BLANK_PAPER" }), "Nộp chủ động\nNộp trắng");
  assert.equal(gradeExplanation({ reason: "VERIFYING", incidentStatus: "CONFIRMED" }), "Đã xác nhận lỗi hệ thống, chưa khôi phục được");
  assert.equal(gradeExplanation({ reason: "MAKEUP_PENDING", incidentStatus: "RESOLVED", missingScore: true }),
    "Đã bố trí làm bù, chưa có điểm");
  assert.equal(gradeExplanation({ reason: "CLOSED" }), "Đã đóng bài");
  assert.equal(gradeExplanation({ reason: "Nội dung sai", incidentStatus: "CONFIRMED", missingScore: true }, true), "Nội dung sai");
});

test("bind the current enrollment by user id in this class, or wait for synchronized reports", () => {
  const bind = reportIndex(book, roster);
  assert.equal(bind(student, root).officialScore, 80);
  assert.equal(bind({ ...student, classId: "other" }, root).needsRefresh, true);
  assert.equal(bind({ enrollmentId:"new" }, root).needsRefresh, true);
  assert.deepEqual(bind({ enrollmentId:"new" }, { ...root, officialScore:20, completed:true }),
    { id: root.id, needsRefresh: true });
  assert.equal(bind({ ...student, userId:"left" }, { ...root, completed:true, officialScore:72 }).needsRefresh, true);
  assert.equal(bind({ ...student, userId:"removed" }, { ...root, completed:false, officialScore:0 }).needsRefresh, true);
});

test("a personal report retries a changed membership once, including empty and single-assignment reports", async t => {
  const departed = { ...book, students: [] };
  let reads = 0;
  let active = false;
  t.mock.method(globalThis, "fetch", async () => Response.json(active && ++reads > 1 ? book : departed));
  for (const details of [
    { student, assignments: [], quizzes: [] },
    { student, assignment: { ...root, completed: true, officialScore: 72 }, items: [{ lessonId: "bubble" }] },
  ]) {
    const result = await loadProgressWithGrades("c", async () => details);
    assert.deepEqual(result, { needsRefresh: true });
  }
  active = true;
  const report = await loadProgressWithGrades("c", async () => ({ student, assignments: [root, child], quizzes: [] }));
  assert.equal(reads, 2);
  assert.equal(report.student.enrollmentId, "new");
  assert.equal(report.book.students[0].results[0].score, 80);
  assert.deepEqual(await loadProgressWithGrades("other", async () => ({ student, assignments: [], quizzes: [] })),
    { needsRefresh: true });
});

test("both read orders detect a new recipient or makeup, without treating a page as the full report", async t => {
  const legacy = { id: "legacy", kind: "quiz", status: "Closed" };
  const older = { student, assignments: [root], quizzes: [], hasUnverifiedQuizHistory: true, unverifiedQuizIds: [legacy.id] };
  const before = { ...book, students: [{ userId: student.userId, results: [rootGrade, { id: legacy.id }] }], works: [root, legacy] };
  let current;
  t.mock.method(globalThis, "fetch", async () => Response.json(current));
  for (const work of [child, { id: "new", status: "Active", kind: "quiz" }, { id: "other", status: "Closed", kind: "quiz" }]) {
    const latest = work.kind === "quiz" ? { ...older, quizzes: [work] } : { ...older, assignments: [root, work] };
    const updated = { ...before, works: [...before.works, work],
      students: [{ userId: student.userId, results: [...before.students[0].results, { id: work.id }] }] };
    for (const reportFirst of [false, true]) {
      let reads = 0;
      current = reportFirst ? updated : before;
      const actual = await loadProgressWithGrades("c", async () => {
        if (++reads === 1) return reportFirst ? older : latest;
        current = updated;
        return latest;
      });
      assert.equal(reads, 2);
      assert.deepEqual(actual, { ...latest, book: updated });
    }
    assert.deepEqual(await loadProgressWithGrades("c", async () => older), { needsRefresh: true, resultChanged: true });
    const page = { items: [{ student, assignment: root }] };
    assert.deepEqual(await loadProgressWithGrades("c", async () => page), { ...page, book: updated });
    assert.equal((await loadProgressWithGrades("c", async () => ({ student, assignment: root }))).needsRefresh, undefined);
  }
});

test("work pages compare the unfiltered total with this delivery's current recipients in both read orders", async t => {
  let current;
  t.mock.method(globalThis, "fetch", async () => Response.json(current));
  for (const key of ["assignment", "quiz"]) {
    const first = { student, [key]: { id: root.id } };
    const second = { ...first, student: { enrollmentId: "late", userId: "late" } };
    const oldPage = { page: 0, items: [first], total: 1 };
    const newPage = { page: 0, items: [first, second], total: 2 };
    const oldBook = { ...book, students: [...book.students, { userId: "late", results: [childGrade] }] };
    const newBook = { ...oldBook, works: [{ ...root, recipientUserIds: ["learner", "late", "left"] }, child],
      students: [book.students[0], { userId: "late", results: [childGrade, rootGrade] }] };
    const scope = { workId: root.id, query: "" };
    for (const reportFirst of [false, true]) {
      let reads = 0;
      current = reportFirst ? newBook : oldBook;
      const result = await loadProgressWithGrades("c", async () => {
        if (++reads === 1) return reportFirst ? oldPage : newPage;
        current = newBook;
        return newPage;
      }, scope);
      assert.equal(reads, 2);
      assert.deepEqual(result, { ...newPage, book: newBook });
    }
    for (const page of [oldPage, { items: [], total: 0 }]) {
      assert.deepEqual(await loadProgressWithGrades("c", async () => page, scope), { needsRefresh: true });
      const searched = await loadProgressWithGrades("c", async () => page, { ...scope, query: "An" });
      assert.deepEqual(searched, { ...page, book: newBook });
    }
    const partial = { ...newPage, page: 1, items: [second] };
    assert.deepEqual(await loadProgressWithGrades("c", async () => partial, scope), { ...partial, book: newBook });
  }
});

test("a personal deadline changed between report requests is retried once and a persistent mismatch stays hidden", async t => {
  const later = { ...rootGrade, dueAt: "2030-01-01T17:00:00Z" };
  const updated = { ...book, students: [{ userId: student.userId, results: [later] }] };
  t.mock.method(globalThis, "fetch", async () => Response.json(updated));
  const old = { ...root, cutoff: "2025-01-01T17:00:00Z", timing: "OVERDUE", reception: "EXPIRED" };
  const current = { ...root, cutoff: "2030-01-02T00:00:00+07:00", timing: "NONE", reception: "OPEN" };
  for (const report of [record => ({ student, assignments: [record], quizzes: [] }),
    record => ({ student, assignment: record }), record => ({ items: [{ student, quiz: record }] })]) {
    let reads = 0;
    const data = await loadProgressWithGrades("c", async () => report(++reads === 1 ? old : current));
    assert.deepEqual(data, { ...report(current), book: updated });
    assert.equal(reads, 2);
    const stale = await loadProgressWithGrades("c", async () => report(old));
    assert.deepEqual(stale, { needsRefresh: true, deadlineChanged: true });
  }
});

test("equal deadlines do not hide a submission, cancellation, new receipt or score change between the two reads", async t => {
  const quiz = { id: "q", kind: "quiz", status: "Active" };
  const submittedAt = "2027-01-03T07:00:00Z";
  const dueAt = "2027-01-05T17:00:00Z";
  const submitted = { id: "q", score: 85, dueAt, completed: true, reason: "SUBMITTED", submittedAt };
  const waiting = { ...submitted, score: null, completed: false, reason: null, submittedAt: null };
  const canceled = { ...submitted, score: 0, reason: "Quiz canceled", canceled: true };
  const reportRow = ({ score, dueAt, ...rest }) => ({
    ...rest, officialScore: score, cutoff: dueAt, canceled: Boolean(rest.canceled),
    reception: rest.canceled ? "CLOSED" : "OPEN", statistics: { submissions: rest.completed ? 1 : 0 },
  });
  let current;
  t.mock.method(globalThis, "fetch", async () => Response.json({
    classId: "c", works: [{ ...quiz, status: current.canceled ? "Canceled" : quiz.status }],
    students: [{ userId: student.userId, results: [current] }],
  }));
  for (const [old, next] of [
    [waiting, submitted], [submitted, canceled], [submitted, { ...submitted, score: 90 }],
    [submitted, { ...submitted, submittedAt: "2027-01-03T08:00:00Z" }],
    [submitted, { ...submitted, creditedMakeupId: "m", creditedMakeupDueAt: "2027-01-07T17:00:00Z" }],
    [submitted, { ...submitted, incidentStatus: "VERIFYING" }],
    [{ ...submitted, replacement: false }, { ...submitted, replacement: true }],
    [{ ...waiting, canPlay: true }, { ...waiting, canPlay: false }],
    [submitted, { ...submitted, verifyingMakeupId: "m" }],
  ]) {
    for (const [left, right] of [[old, next], [next, old]]) {
      current = right;
      let reads = 0;
      const fresh = await loadProgressWithGrades("c", async () => ({
        student, assignments: [], quizzes: [reportRow(++reads === 1 ? left : right)],
      }));
      assert.equal(reads, 2);
      assert.deepEqual(fresh.quizzes, [reportRow(right)]);
      const stale = await loadProgressWithGrades("c", async () => ({ items: [{ student, quiz: reportRow(left) }] }));
      assert.deepEqual(stale, { needsRefresh: true, resultChanged: true });
    }
  }
  current = { ...submitted, creditedMakeupId: "m" };
  const original = { ...reportRow(current), statistics: { submissions: 0 }, submittedAt: "2027-01-03T14:00:00+07:00" };
  const linked = await loadProgressWithGrades("c", async () => ({ student, quiz: original }));
  assert.equal(linked.quiz.statistics.submissions, 0);
});

test("a concurrent stage completion is detected even before the set has a score or a submission time", async t => {
  const progress = { ...rootGrade, completed: false, score: null, passed: { bubble: [1,3] } };
  t.mock.method(globalThis, "fetch", async () => Response.json({ ...book, works: [{ ...root, status: "Active" }],
    students: [{ userId: student.userId, results: [progress] }] }));
  const partial = { id: root.id, completed: false, officialScore: null,
    passedStages: 1, totalStages: 3, completedItems: 0, assignedItems: 2 };
  const result = await loadProgressWithGrades("c", async () => ({ student, assignment: partial }));
  assert.deepEqual(result, { needsRefresh: true, resultChanged: true });
  const aligned = await loadProgressWithGrades("c", async () => ({ student, assignment: { ...partial, passedStages: 2, completedItems: 1 } }));
  assert.equal(aligned.assignment.passedStages, 2);
});

test("practice statistics uses the delivery endpoint, independent of the filtered roster", async t => {
  t.mock.method(globalThis, "fetch", async path => {
    assert.equal(path, "/api/instructor/classes/class%201/assignments/work%2F1/results/statistics");
    return Response.json({ attempts: 3 });
  });
  assert.equal((await getPracticeStatistics("class 1", "work/1")).attempts, 3);
});

test("rendered reports reconcile rejoined learners, scoped makeups, concurrent updates and submission counts", async t => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: "report-fixture",
      load(id) {
        if (id.endsWith("/shared/hooks/useApiDataWithErrorToast.js")) return `
          export const request = {};
          export const useApiDataWithErrorToast = () => request;
        `;
      },
    }],
  });
  globalThis.window = { history: { state: {} } };
  t.after(async () => { delete globalThis.window; await server.close(); });
  const load = file => server.ssrLoadModule("/src/features/instructor/" + file);
  const { request } = await server.ssrLoadModule("/src/shared/hooks/useApiDataWithErrorToast.js");
  const { ClassroomContext } = await load("workspace/useClassrooms.js");
  const { default: StudentReport, StudentAssignmentPage } = await load("reports/StudentProgressDetailPage.jsx");
  const { default: QuizReport } = await load("quizzes/QuizResults.jsx");
  const { PracticeStatisticsTable } = await load("reports/AttemptStatistics.jsx");
  const { default: Gradebook } = await load("reports/Gradebook.jsx");
  const context = { classData: () => ({ students:roster, assignments:[root,child], quizzes:[] }), lessonName: id => id };
  function markup(component, data, props = {}, search = "") {
    request.data = data;
    return renderToStaticMarkup(h(ClassroomContext.Provider, { value:context },
      h(MemoryRouter, { initialEntries: ["/c/new/game" + search] },
        h(Routes, null, h(Route, { path:"/:classId/:enrollmentId/:assignmentId", element:h(component,props) })))));
  }
  function render(...args) {
    return markup(...args).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  }
  const page = (work, result) => ({
    student, assignment:work, items:details, className: "Class",
    book: { ...book, works: [work, ...book.works.filter(entry => entry.id !== work.id)],
      students: [{ userId: student.userId, results: [result] }] },
  });

  await t.test("a set appears once with its official score and its detail page offers history in a dialog", () => {
    const setReport = { student, assignments: [root], quizzes: [], assignmentItems: { game: details },
      book: page(root, { ...rootGrade, score: 93.941667, reason: "COMPLETED" }).book };
    const compact = markup(StudentReport, setReport);
    assert.equal(compact.match(/<tr role="row"/g).length, 2); // Header plus one delivery, despite two algorithms.
    assert.match(compact, /href="\/instructor\/classes\/c\/students\/new\/assignments\/game"/);
    assert.match(compact, /aria-label="Xem chi tiết bộ thử thách, Sorting"/);
    assert.match(compact, /93,94 \/ 100/);
    assert.doesNotMatch(compact, /bubble|selection|Chặng 1|Lần làm gần nhất|>Hoàn thành</);
    assert.match(compact, /Đã hoàn thành/);
    const itemDetails = markup(StudentAssignmentPage, {
      ...page(root, rootGrade), items: [{ ...details[0], hasAttemptHistory: true }, details[1]],
    });
    assert.match(itemDetails, /aria-label="Xem lịch sử lượt làm, bubble"/);
    assert.match(itemDetails, /<button [^>]*aria-haspopup="dialog"[^>]*>bubble<\/button>/);
    assert.match(itemDetails, /<button [^>]*aria-haspopup="dialog"[^>]*aria-label="Xem lịch sử lượt làm, bubble"/);
    assert.doesNotMatch(itemDetails, /\/attempts|<dialog/);
    assert.match(itemDetails, /disabled="" aria-label="Chưa có lượt làm, selection"/);
    const scores = itemDetails.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    assert.match(scores, /Chặng 1 80 Đã qua/);
    assert.match(scores, /Chặng 3 100 Đã qua/);
    assert.doesNotMatch(itemDetails, /·/);
  });

  await t.test("progress counts algorithms, including when four of six stages complete only three algorithms", () => {
    const stages = { binary: [1], linear: [1], bst: [1], linked: [1, 2, 3] };
    const work = { ...root, stages, status: "Active", title: "Search" };
    const result = { ...rootGrade, completed: false, score: null, passed: { ...stages, linked: [1] },
      best: { binary: { 1: 94.3 }, linear: { 1: 93 }, bst: { 1: 94.6 }, linked: { 1: 0 } } };
    const html = markup(StudentAssignmentPage, {
      ...page(work, result), items: [{ lessonId: "binary", latestAttemptAt: "2027-01-02T08:44:00Z" }],
    });
    const summary = html.match(/<dl class="progress-set-summary">.*?<\/dl>/)[0];
    assert.match(summary, /3\/4 thuật toán/);
    assert.match(summary, /<progress [^>]*value="3" max="4"/);
    assert.doesNotMatch(summary, /chặng|4\/6|·/i);
    assert.equal(html.match(/94,3/g).length, 1);
    assert.equal(html.match(/Chặng 1/g).length, 1);
    const rows = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    assert.match(rows, /Lớp Class/);
    assert.match(rows, /02\/01\/2027 15:44/);
    assert.match(rows, /linked.*1\/3 chặng.*Chặng 1 0 Đã qua.*Chặng 2 — Chưa qua.*Chặng 3 — Chưa qua/);
    assert.doesNotMatch(markup(StudentAssignmentPage, page({ ...work, stages: {} }, { ...result, passed: {} })), /<progress /);
  });

  await t.test("report timestamps keep the classroom date, including midnight and missing input", async () => {
    const { reportTime, reportDate } = await load("reports/reportTime.js");
    assert.equal(reportTime("2027-01-01T16:59:59Z"), "01/01/2027 23:59");
    assert.equal(reportTime("2027-01-01T17:00:00Z"), "02/01/2027 00:00");
    assert.equal(reportTime("2027-12-31T17:04:00Z"), "01/01/2028 00:04");
    assert.equal(reportDate("2027-01-02"), "02/01/2027");
    for (const value of [null, undefined, "", "invalid"]) assert.equal(reportTime(value), "—");
  });

  await t.test("repeated titles stay distinct across pages and the selected delivery is pinned", () => {
    // Repeated names must remain distinct even across pages and without embedded lesson details.
    const sets = Array.from({length: 11}, (_, i) => ({ ...root, id: "delivery-" + i }));
    const many = { student, assignments: sets, quizzes: [], book: { ...book, works: sets,
      students: [{ userId: student.userId, results: sets.map(({ id }) => ({ ...rootGrade, id })) }] } };
    const firstPage = markup(StudentReport, many);
    assert.equal(firstPage.match(/Xem chi tiết bộ thử thách, Sorting/g).length, 10);
    assert.doesNotMatch(firstPage, /#delivery-10/);
    const lastPage = markup(StudentReport, many, {}, "?assignmentPage=1");
    assert.equal(lastPage.match(/Xem chi tiết bộ thử thách, Sorting/g).length, 1);
    assert.match(lastPage, /#delivery-10/);
    const picked = markup(StudentReport, many, {}, "?assignmentId=delivery-10");
    assert.match(picked, /<tbody[^>]*><tr [^>]*aria-current="true".*?\/assignments\/delivery-10"/);
    assert.doesNotMatch(picked, /#delivery-9/);
  });

  const limited = render(StudentAssignmentPage, page(child,childGrade));
  assert.match(limited, /1\/1 thuật toán/);
  assert.match(limited, /100 Chặng 3/);
  assert.doesNotMatch(limited, /selection|Chặng 1|800|1\/1 chặng|·/);

  const blocked = { ...root, timing: "DUE_SOON", reception: "OPEN", canPlay: false };
  const denied = page(blocked, { ...rootGrade, canPlay: false, completed: false, score: null });
  const report = { ...denied, assignments: [blocked], assignmentItems: { game: details }, quizzes: [] };
  assert.match(render(StudentReport, report), /Chưa thể làm bài/);
  assert.doesNotMatch(render(StudentReport, report, {}, "?filter=soon"), /Sorting/);
  const partial = { ...rootGrade, score:20, passed: { bubble:[1] }, best:{ bubble:{1:80} }, reason:"DEVICE_CHANGED" };
  const synced = render(StudentAssignmentPage, page(root, partial));
  assert.match(synced, /Đã hoàn thành/);
  assert.match(synced, /20 \/ 100/);
  assert.match(synced, /0\/2 thuật toán/);
  assert.doesNotMatch(synced, /1\/3 chặng/);
  const reloading = render(StudentAssignmentPage, { ...page(root, partial), student: { enrollmentId:"new" } });
  assert.match(reloading, /tải lại kết quả/);
  assert.doesNotMatch(reloading, /Chưa hoàn thành/);

  const incident = { ...partial, incidentStatus: "CONFIRMED", reason:"VERIFYING", completed:false, score:null };
  const data = page(root,incident);
  for (const result of [
    render(StudentAssignmentPage, data),
    render(StudentReport, { ...data, assignments:[root], assignmentItems: { game:details }, quizzes:[] }),
    render(Gradebook, data.book, { classroom:{ id:"c" }, members:roster, request }, "?workId=game"),
  ]) {
    assert.match(result, /Đã xác nhận lỗi hệ thống/);
    assert.match(result, /Chưa hoàn thành/);
    assert.doesNotMatch(result, /Đang xác minh/);
  }

  const questions = render(QuizReport, { submissions:2, latestSubmissions:1, manualSubmissions:1, automaticSubmissions:1,
    timedSubmissions:2, totalDurationSeconds:124, averageDurationSeconds:62,
    submissionReasons:{ SUBMITTED:1, DEVICE_CHANGED:1 },
    questions:[{questionId:"multi",prompt:"Choose two",correct:1,incorrect:0,blank:1,comparable:2,unknown:0}] });
  assert.match(questions, /Lượt nộp · 2/);
  assert.match(questions, /1\/2 · 50%/);
  assert.match(questions, /1 phút 2 giây/);
  assert.doesNotMatch(questions, /lượt mới nhất/);
  assert.match(questions, /lượt nộp hợp lệ/);
  const canceled = render(QuizReport, { submissions: 1, manualSubmissions: 1, automaticSubmissions: 0,
    questions: [{questionId:"multi",prompt:"Choose two",correct:1,incorrect:0,blank:0,comparable:1,unknown:0}] },
  { canceled: true });
  assert.match(canceled, /Đã hủy/);
  assert.match(canceled, /chỉ dùng để tra cứu/);
  assert.match(canceled, /1\/1 · 100%/);
  assert.doesNotMatch(canceled, /lượt nộp hợp lệ/);

  const review = page(root, { ...partial, incidentStatus: "VERIFYING", incidentStages: { bubble: [3], selection: [2] } });
  const grades = render(Gradebook, review.book, { classroom: { id:"c" }, members: roster, request }, "?workId=game");
  assert.match(grades, /bubble · Chặng 3 \/ selection · Chặng 2/);
  const quiz = { id: "quiz", title: "Quiz 1", kind: "quiz", status: "Closed", recipientUserIds: [student.userId] };
  const retry = { ...quiz, id: "makeup", parentId: quiz.id, title: "Quiz 1 makeup", status: "Active" };
  const quizGrade = { id: quiz.id, score: 85, completed: true, creditedMakeupId: retry.id,
    creditedMakeupDueAt: "2027-01-05T17:00:00Z", submittedAt: "2027-01-05T01:00:00Z" };
  const makeupGrade = { id: retry.id, score: 85, completed: true, dueAt: quizGrade.creditedMakeupDueAt, preciseDeadline: false };
  const gradedQuiz = { ...book, works: [quiz, retry], students: [{ userId: student.userId, results: [quizGrade, makeupGrade] }] };
  const sourced = render(Gradebook, gradedQuiz, { classroom: { id: "c" }, members: roster, request }, "?workId=quiz");
  assert.match(sourced, /Tính điểm từ đợt bù #makeup/);
  assert.match(sourced, /Hạn bù \(UTC\+7\) Hết ngày 05\/01\/2027/);
  const personal = render(StudentReport, { student, assignments: [], quizzes: [{ ...quiz, statistics: { submissions: 1 } }],
    book: gradedQuiz }, {}, "?tab=quizzes");
  assert.match(personal, /Tính điểm từ đợt bù #makeup/);
  assert.match(personal, /Đợt bù kết thúc lúc \(UTC\+7\) 06\/01\/2027 00:00/);

  const due = { ...quiz, status: "Active", title: "Quiz có lượt thay thế", timing: "DUE_SOON", statistics: { submissions: 1 } };
  const removed = { ...quiz, id: "removed", title: "Lịch sử hủy", status: "Canceled", statistics: { submissions: 1 } };
  const untouched = { ...removed, id: "untouched", title: "Hủy trước khi làm", statistics: { submissions: 0 } };
  const filteredReport = { student, assignments: [], quizzes: [due, removed, untouched], book: {
    ...book, works: [due, removed, untouched], students: [{ userId: student.userId, results: [
      { id: due.id, completed: true, replacement: true, canPlay: true, score: 66.67 },
      { id: removed.id, completed: true, score: 0 }, { id: untouched.id, completed: false, score: 0 },
    ] }],
  } };
  const filter = id => render(StudentReport, filteredReport, {}, "?tab=quizzes&filter=" + id);
  assert.match(filter("soon"), /Quiz có lượt thay thế.*Đã hoàn thành.*Còn lượt thay thế.*Sắp đến hạn.*66,67/);
  for (const status of ["submitted", "missing", "soon", "overdue"])
    assert.doesNotMatch(filter(status), /Lịch sử hủy|Hủy trước khi làm/);
  for (const status of ["", "canceled"]) assert.match(filter(status), /Lịch sử hủy.*Hủy trước khi làm/);
  assert.doesNotMatch(filter("canceled"), /Quiz có lượt thay thế/);
  filteredReport.book.students[0].results[0].replacement = false;
  assert.doesNotMatch(filter("soon"), /Quiz có lượt thay thế/);

  const pending = { ...gradedQuiz, students: [{ userId: student.userId, results: [
    { ...quizGrade, completed: true, incidentStatus: "RESOLVED", score: null, reason: "VERIFYING", verifyingMakeupId: retry.id,
      creditedMakeupId: "earlier" },
    { id: retry.id, completed: true, incidentStatus: "VERIFYING", score: null, reason: "VERIFYING", missingScore: true },
  ] }] };
  const unresolved = render(Gradebook, pending, { classroom:{ id: "c" }, members: roster, request }, "?workId=quiz");
  assert.match(unresolved, /Đang xác minh đợt bù #makeup/);
  assert.doesNotMatch(unresolved, /Đã xử lý|85 \/ 100|Tính điểm từ đợt bù/);
  const beforeResolution = render(StudentReport, { student, assignments: [], quizzes: [{
    ...quiz, statistics: { submissions: 1, bestPoints: 85 }, maxPoints: 100,
  }], book: pending }, {}, "?tab=quizzes");
  assert.match(beforeResolution, /Đang xác minh đợt bù #makeup/);
  assert.doesNotMatch(beforeResolution, /Đã xử lý|85 \/ 100|Tính điểm từ đợt bù/);
  const source = { ...book, students: [{ userId: student.userId, results: [
    { ...rootGrade, creditedMakeupId: child.id, creditedMakeupDueAt: "2027-01-05T17:00:00Z" }, childGrade,
  ] }] };
  const timeOrigin = render(Gradebook, source, { classroom:{ id: "c" }, members: roster, request }, "?workId=game");
  assert.match(timeOrigin, /Giờ nộp từ đợt bù #child/);
  assert.doesNotMatch(timeOrigin, /Tính điểm từ đợt bù/);
  const missingPractice = page(root, { ...rootGrade, score: null, verifyingMakeupId: child.id, reason: "VERIFYING" });
  const underReview = render(StudentAssignmentPage, missingPractice);
  assert.match(underReview, /Đang xác minh đợt bù #child/);
  assert.doesNotMatch(underReview, /80 \/ 100/);

  const overdue = { ...retry, statistics: { submissions: 0 }, timing: "OVERDUE" };
  const quizDetails = { student, assignments: [], quizzes: [{ ...quiz, statistics: { submissions: 1 } }, overdue],
    book: { ...gradedQuiz, students: [{ userId: student.userId, results: [
      { id: quiz.id, score: 85, completed: true }, { ...makeupGrade, completed: false, score: 0 },
    ] }] } };
  const withMakeup = render(StudentReport, quizDetails, {}, "?tab=quizzes");
  assert.match(withMakeup, /Quiz 1 makeup/);
  assert.match(withMakeup, /Bù cho bài #quiz/);
  assert.doesNotMatch(withMakeup, /Quiz quá hạn/);
  const unrelated = { ...overdue, id: "regular", title: "Regular quiz", parentId: null };
  quizDetails.quizzes.push(unrelated);
  quizDetails.book.works.push(unrelated);
  quizDetails.book.students[0].results.push({ id: unrelated.id, completed: false, score: 0 });
  const filtered = render(StudentReport, quizDetails, {}, "?tab=quizzes&filter=overdue");
  assert.match(filtered, /Quiz quá hạn 1/);
  assert.match(filtered, /Regular quiz/);
  assert.doesNotMatch(filtered, /Quiz 1 makeup/);
  const practiceDetails = { student, quizzes: [], assignments: [
    { ...root, timing: "OVERDUE" }, { ...child, timing: "OVERDUE" },
  ], assignmentItems: { game: [{ lessonId: "bubble", status: "TIMED_OUT" }] },
  book: { ...book, students: [{ userId: student.userId, results: [{ id: root.id, completed: false }, { id: child.id, completed: false }] }] } };
  const filteredItems = render(StudentReport, practiceDetails, {}, "?tab=assignments&filter=overdue");
  // The two missing algorithms belong to a single overdue set.
  assert.match(filteredItems, /Bộ quá hạn 1/);
  assert.match(filteredItems, /Sorting/);
  assert.doesNotMatch(filteredItems, /Makeup/);

  const stats = { attempts:3, timedAttempts:2, totalDurationSeconds:125.5, averageDurationSeconds:62.75,
    verifiedErrors:7, timedOutAttempts:1, deviceChanges:2 };
  const summary = render(PracticeStatisticsTable, null, { data: { ...stats, lessons:[{ ...stats, lessonId:"bubble", stage:3 }] } });
  assert.match(summary, /Nộp do đổi thiết bị 2/);
  assert.match(summary, /Lỗi đã xác nhận 7/);
  assert.match(summary, /bubble Chặng 3/);
  assert.match(summary, /1 phút 2,75 giây/);
  const bubble = { attempts: 1, timedAttempts: 1, totalDurationSeconds: 31, averageDurationSeconds: 31,
    timedOutAttempts: 0, deviceChanges: 0, lessonId: "bubble" };
  const stages = render(PracticeStatisticsTable, null, { data: { ...bubble, attempts: 2, timedAttempts: 2,
    totalDurationSeconds: 62, verifiedErrors: 3, lessons: [
      { ...bubble, stage: 1, verifiedErrors: 2 }, { ...bubble, stage: 3, verifiedErrors: 1 },
    ] } });
  assert.match(stages, /Lỗi đã xác nhận 3/);
  assert.match(stages, /không tính thời gian bảo trì/);
  assert.match(stages, /Tổng thời gian 1 phút 2 giây/);
  assert.match(stages, /bubble Chặng 1 .*31 giây Lỗi đã xác nhận 2 .*bubble Chặng 3 .*31 giây Lỗi đã xác nhận 1/);
});
