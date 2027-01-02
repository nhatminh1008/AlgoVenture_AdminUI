import test from "node:test";
import assert from "node:assert/strict";
import { act, createElement as h, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route, useNavigate } from "react-router-dom";
import { createServer } from "vite";

// Render the actual hooks and routes with a small local DOM. Tests control responses and
// advance only application timers, so a slow fetch is deterministic without waiting 30 seconds.
async function portal(t, role = "instructor") {
  const server = await createServer({
    configFile: false, server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const load = path => server.ssrLoadModule("/src/" + path);
  const { ToastContext } = await load("shared/components/useActionToast.js");
  const { AuthSessionContext } = await load("auth/AuthSessionContext.js");
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  class Element extends EventTarget {
    nodeType = 1;
    ownerDocument = document;
    style = {};
    children = [];
    text = "";
    constructor(tag) { super(); this.nodeName = this.tagName = tag.toUpperCase(); }
    get options() { return this.children; }
    get all() { return [this, ...this.children.flatMap(node => node.all ?? [])]; }
    get textContent() { return this.text + this.children.map(node => node.textContent ?? node.nodeValue).join(" "); }
    set textContent(value) { this.text = value; if (!value) this.children = []; }
    appendChild(node) { this.children.push(node); node.parentNode = this; }
    removeChild(node) { this.children = this.children.filter(other => other !== node); }
    insertBefore(node, next) { this.children.splice(this.children.indexOf(next), 0, node); node.parentNode = this; }
    setAttribute(key, value) { this[key] = value; }
    removeAttribute(key) { delete this[key]; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    focus() { document.activeElement = this; }
    get props() { return this[Object.keys(this).find(key => key.startsWith("__reactProps"))]; }
  }
  document.createElement = name => new Element(name);
  document.createElementNS = (_, name) => new Element(name);
  document.createTextNode = nodeValue => ({ nodeType: 3, nodeValue, ownerDocument: document });
  const timers = new Set(), items = new Map();
  const window = document.defaultView = Object.assign(new EventTarget(), {
    document, HTMLIFrameElement: class {}, location: { search: "" }, history: { state: {} },
    setTimeout: fn => { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
    sessionStorage: {
      getItem: key => items.get(key), setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key),
    },
  });
  Object.assign(globalThis, { document, window, IS_REACT_ACT_ENVIRONMENT: true });
  const host = new Element("main");
  const root = createRoot(host);
  t.after(async () => {
    await act(async () => root.unmount());
    await server.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
  const render = element => act(async () => root.render(h(ToastContext.Provider, { value: () => {} },
    h(AuthSessionContext.Provider, { value: { user: { role, id: "teacher" } } }, element))));
  const button = label => host.all.find(row => row.tagName === "BUTTON" &&
    (row["aria-label"] === label || row.textContent.includes(label)));
  return { load, render, host, timers, button, window };
}

const csrf = () => Promise.resolve(Response.json({ headerName: "X-CSRF", token: "fixture" }));

test("a slow instructor inbox accepts each response, filters old roles and synchronizes one receipt", async t => {
  const { load, render, window, host, timers, button } = await portal(t);
  const { default: Notices } = await load("features/instructor/workspace/InstructorNotices.jsx");
  const reads = [], writes = [];
  t.mock.method(globalThis, "fetch", url => {
    if (url.endsWith("/csrf")) return csrf();
    if (url.endsWith("/read")) {
      writes.push(url);
      return new Response(null, { status: 204 });
    }
    const request = Promise.withResolvers();
    reads.push(request);
    return request.promise;
  });
  await render(h(Notices));
  const notice = { createdAt: "2031-01-03T15:00:00Z", kind: "MAINTENANCE", id: "50", title: "Maintenance", message: "Update" };
  const complete = (i, read = false) => act(async () => reads[i].resolve(Response.json([
    { ...notice, read, message: "Update " + i },
    { ...notice, id: "10", kind: "QUIZ_COMPLETED", title: "Former learner" },
    { ...notice, id: "11", kind: "WORK_CANCELED", title: "Former learner" },
  ])));
  for (let i = 0; i < 4; i++) {
    assert.equal(timers.size, 0);
    await act(async () => window.dispatchEvent(new Event("focus")));
    assert.equal(reads.length, i + 1);
    await complete(i);
    assert.match(host.textContent, new RegExp("Update " + i));
    assert.match(host.textContent, /1\s+chưa đọc/);
    assert.doesNotMatch(host.textContent, /Former learner/);
    assert.equal(timers.size, 1);
    if (i < 3) await act(async () => { [...timers][0](); });
  }
  const details = host.all.find(row => row.tagName === "DETAILS");
  details.open = true;
  await act(async () => details.dispatchEvent(new Event("toggle")));
  assert.deepEqual(writes, []);
  await act(async () => button("Đánh dấu đã đọc").props.onClick());
  assert.deepEqual(writes, ["/api/instructor/notices/50/read"]);
  assert.doesNotMatch(host.textContent, /chưa đọc/);
  await act(async () => window.dispatchEvent(new Event("online")));
  await complete(4, true);
  assert.match(host.textContent, /Update 4/);
  assert.doesNotMatch(host.textContent, /chưa đọc/);
});

test("an admin retries a lost response with one event id and acknowledges only a successful schedule", async t => {
  const { load, render, host, button, window } = await portal(t, "admin");
  const { default: Form } = await load("features/admin/settings/MaintenanceNoticeForm.jsx");
  const posts = [];
  t.mock.method(globalThis, "fetch", (url, options) => {
    if (url.endsWith("/csrf")) return csrf();
    assert.equal(url, "/api/admin/maintenance-schedule");
    posts.push(JSON.parse(options.body));
    if (posts.length === 1) throw new Error("Lost response");
    return new Response(null, { status: 204 });
  });
  await render(h(Form));
  const controls = host.all.filter(node => ["INPUT", "TEXTAREA"].includes(node.tagName));
  for (const [i, value] of ["2098-01-02T20:00", "2098-01-02T21:00", "Bảo trì"].entries()) {
    await act(async () => controls[i].props.onChange({ target: { value } }));
  }
  for (let i = 0; i < 2; i++) {
    await act(async () => host.all.find(node => node.tagName === "FORM").props.onSubmit({ preventDefault() {} }));
    await act(async () => button("Gửi thông báo").props.onClick());
  }
  assert.equal(posts.length, 2);
  assert.deepEqual(posts[0], posts[1]);
  assert.equal(posts[1].startsAt, "2098-01-02T13:00:00.000Z");
  assert.ok(posts[1].eventId);
  assert.equal(window.sessionStorage.getItem("algoventure.pending-maintenance:" +
    JSON.stringify(["teacher", posts[1].startsAt, posts[1].endsAt, posts[1].message])), undefined);
});

test("a score refreshed in the gradebook is immediately visible in progress, and a departure cannot reuse a stale result", async t => {
  const { load, render, host, timers, button } = await portal(t);
  const { ClassroomProvider } = await load("features/instructor/workspace/ClassroomContext.jsx");
  const { default: Classroom } = await load("features/instructor/classrooms/ClassroomDetailPage.jsx");
  const { default: Progress } = await load("features/instructor/reports/StudentProgressPage.jsx");
  const { default: Export } = await load("features/instructor/reports/ResultsExportPage.jsx");
  const classroom = { id: "c", name: "Class", level: "basic" };
  const quiz = { id: "q", title: "Quiz", classId: "c", status: "Published", kind: "quiz" };
  const student = { id: "old", userId: "u", name: "Linh", email: "linh@example.test", classId: "c", quizzesSubmitted: 1 };
  let score = 72, present = true, canExport = false, reports = 0;
  t.mock.method(globalThis, "fetch", url => {
    const students = present ? [{ ...student, score }] : [];
    if (url.endsWith("/state")) return Response.json({ classes: [classroom], students, assignments: [], quizzes: [quiz] });
    if (url.endsWith("/roster")) return Response.json({ classId: "c", students, departures: [] });
    if (url.endsWith("/gradebook")) return Response.json({
      classId: "c", quizAverage: score, canExport, blocker: canExport ? "" : "Đang xử lý bài nộp",
      works: [{ ...quiz, recipientUserIds: present ? ["u"] : [] }],
      students: students.map(person => ({ ...person, quizAverage: score, results: [{ id: "q", score, completed: true }] })),
    });
    if (url.includes("/quizzes/q/results?")) {
      reports++;
      return Response.json({ page: 0, pages: 1, total: 1, items: [{
        student: { ...student, enrollmentId: "new" },
        quiz: { ...quiz, completed: true, officialScore: score, statistics: { submissions: 1, bestPoints: score }, maxPoints: 100 },
      }] });
    }
    return Response.json([]);
  });
  let go;
  function Pages() {
    const navigate = useNavigate();
    useEffect(() => { go = navigate; }, [navigate]);
    return h(Routes, null,
      h(Route, { path: "/classes/:classId", element: h(Classroom) }),
      h(Route, { path: "/progress", element: h(Progress) }),
      h(Route, { path: "/export", element: h(Export) }));
  }
  await render(h(MemoryRouter, { initialEntries: ["/classes/c?tab=gradebook"] }, h(ClassroomProvider, null, h(Pages))));
  assert.match(host.textContent, /Điểm quiz trung bình 72/);
  score = 85;
  await act(async () => { await Promise.all([...timers].map(run => run())); });
  assert.match(host.textContent, /Điểm quiz trung bình 85/);
  await act(async () => go("/progress?tab=quizzes&classId=c"));
  assert.match(host.textContent, /Điểm quiz trung bình 85/);
  score = 90;
  await act(async () => { await Promise.all([...timers].map(run => run())); });
  assert.match(host.textContent, /Điểm quiz trung bình 90/);
  present = false;
  await act(async () => go("/progress?tab=quizzes&classId=c&workId=q"));
  assert.equal(reports, 2);
  assert.match(host.textContent, /Danh sách lớp vừa thay đổi/);
  assert.doesNotMatch(host.textContent, /Linh|72/);
  present = true;
  await act(async () => button("Tải lại").props.onClick());
  assert.match(host.textContent, /Linh/);
  assert.match(host.textContent, /90 \/ 100/);
  assert.doesNotMatch(host.textContent, /72/);
  const afterRetry = reports;
  score = 89;
  await act(async () => { await Promise.all([...timers].map(run => run())); });
  assert.equal(reports, afterRetry + 1);
  assert.match(host.textContent, /89 \/ 100/);
  assert.doesNotMatch(host.textContent, /90 \/ 100/);
  present = false;
  await act(async () => { await Promise.all([...timers].map(run => run())); });
  assert.equal(reports, afterRetry + 3);
  assert.doesNotMatch(host.textContent, /Linh|linh@example|89 \/ 100/);
  present = true;
  await act(async () => go("/export?classId=c"));
  assert.match(host.textContent, /Đang xử lý bài nộp/);
  assert.equal(button("Chốt và xuất CSV").props.disabled, true);
  canExport = true;
  await act(async () => button("Kiểm tra lại điều kiện").props.onClick());
  assert.equal(button("Chốt và xuất CSV").props.disabled, false);
});

test("a selected challenge reloads after an extension without mixing a new deadline and an old overdue badge", async t => {
  const { load, render, host, timers, window } = await portal(t);
  const { default: Progress } = await load("features/instructor/reports/StudentProgressPage.jsx");
  const room = { id: "c", name: "Class" };
  const student = { id: "e", enrollmentId: "e", userId: "s", classId: "c", name: "Lan", email: "lan@example.test" };
  const work = { id: "game", title: "Practice", classId: "c", status: "Active", stages: { bubble: [1] } };
  const past = "2025-01-01T17:00:00Z";
  const future = "2099-01-01T17:00:00Z";
  let reports = 0, extended = false;
  const gate = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/state")) return Response.json({ classes: [room], assignments: [work], quizzes: [], students: [student] });
    if (url.endsWith("/gradebook")) return Response.json({
      classId: "c", works: [work], students: [{ ...student, results: [{
        id: work.id, completed: false, score: extended ? null : 0, dueAt: extended ? future : past, preciseDeadline: false,
      }] }],
    });
    if (url.includes("/assignments/game/results?")) {
      reports++;
      if (reports === 2) await gate.promise;
      const stale = reports < 3;
      return Response.json({ total: 1, page: 0, pages: 1, items: [{ student, assignment: {
        ...work, cutoff: stale ? past : future, preciseDeadline: false, timing: stale ? "OVERDUE" : "NONE", reception: stale ? "EXPIRED" : "OPEN",
      } }] });
    }
    return Response.json([]);
  });
  await render(h(MemoryRouter, { initialEntries: ["/progress?tab=assignments&classId=c&workId=game"] }, h(Progress)));
  assert.match(host.textContent, /Quá hạn/);
  assert.match(host.textContent, /0 \/ 100/);
  extended = true;
  await act(async () => { [...timers].forEach(run => run()); });
  await act(async () => window.dispatchEvent(new Event("focus")));
  assert.equal(reports, 2);
  await act(async () => gate.resolve());
  assert.equal(reports, 3);
  assert.match(host.textContent, /01\/01\/2099/);
  assert.doesNotMatch(host.textContent, /Quá hạn|Hết thời gian tiếp nhận|0 \/ 100/);
});

test("late delivery and a replacement changing during a report poll use a single, current snapshot", async t => {
  const { load, render, host, timers } = await portal(t);
  const { default: Progress } = await load("features/instructor/reports/StudentProgressDetailPage.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const student = { enrollmentId: "e", userId: "u", name: "Minh", email: "minh@example.test" };
  const quiz = { id: "q", kind: "quiz", title: "Quiz mới bổ sung" };
  const cutoff = "2099-01-04T17:00:00Z";
  const submittedAt = "2027-01-01T03:00:00Z";
  let reports = 0, books = 0, granted = false;
  t.mock.method(globalThis, "fetch", url => {
    if (url.endsWith("/gradebook")) {
      books++;
      return Response.json({ classId: "c", works: [{ ...quiz, status: "Active" }],
        students: [{ ...student, results: [{ id: quiz.id, completed: true, dueAt: cutoff, replacement: granted,
          submittedAt, score: 80, reason: "SUBMITTED" }] }] });
    }
    assert.equal(url, "/api/instructor/classes/c/students/e/progress");
    const replacement = ++reports > 3;
    return Response.json({ student, assignments: [], quizzes: reports === 1 ? [] : [{ ...quiz, submittedAt, cutoff,
      canceled: false, reason: "SUBMITTED", completed: true, officialScore: 80, replacement,
      timing: replacement ? "DUE_SOON" : "NONE", reception: "OPEN", statistics: { submissions: 1 } }] });
  });
  const classroom = { classData: () => ({ classroom: { id: "c", name: "Class" }, students: [student] }) };
  await render(h(MemoryRouter, { initialEntries: ["/classes/c/students/e?tab=quizzes"] },
    h(ClassroomContext.Provider, { value: classroom }, h(Routes, null,
      h(Route, { path: "/classes/:classId/students/:enrollmentId", element: h(Progress) })))));
  assert.deepEqual([reports, books], [2, 2]);
  assert.match(host.textContent, /Quiz mới bổ sung.*80 \/ 100/);
  assert.doesNotMatch(host.textContent, /Còn lượt thay thế/);
  granted = true;
  await act(async () => { await Promise.all([...timers].map(run => run())); });
  assert.deepEqual([reports, books], [4, 4]);
  assert.match(host.textContent, /Quiz mới bổ sung.*Đã hoàn thành.*Còn lượt thay thế.*Sắp đến hạn.*80 \/ 100/);
  assert.doesNotMatch(host.textContent, /Chưa hoàn thành/);
});

test("student progress loads one row per set, fetches algorithms on demand and refreshes a new stage result", async t => {
  const { load, render, host, timers, button } = await portal(t);
  const { default: Progress, StudentAssignmentPage } = await load("features/instructor/reports/StudentProgressDetailPage.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const student = { enrollmentId: "e", userId: "u", name: "Minh", email: "minh@example.test" };
  const work = { id: "a", title: "Search", kind: "practice", status: "Active", stages: { binary: [1], linked: [1, 2, 3] } };
  const reads = [];
  let completed = false;
  t.mock.method(globalThis, "fetch", url => {
    reads.push(url);
    const score = completed ? 85 : null;
    const reason = completed ? "COMPLETED" : null;
    const assignment = { ...work, completed, reason, officialScore: score, completedItems: completed ? 2 : 1,
      assignedItems: 2, passedStages: completed ? 4 : 2, totalStages: 4 };
    if (url.endsWith("/gradebook")) return Response.json({ classId: "c", works: [work], students: [
      { ...student, results: [{ id: work.id, completed, score, reason, passed: completed ? work.stages : { binary: [1], linked: [1] },
        best: { binary: { 1: 90 }, linked: completed ? { 1: 80, 2: 70, 3: 90 } : { 1: 80 } } }] },
    ] });
    if (url.endsWith("/progress")) return Response.json({ student, assignments: [assignment], quizzes: [] });
    if (url.endsWith("/lessons/linked/attempts?page=0")) return Response.json({
      context: { student, assignmentTitle: work.title }, completedAt: "2027-01-03T00:01:00Z",
      attempts: { page: 0, pages: 1, total: 2, items: [
        { id: "1", receivedAt: "2027-01-02T09:01:00Z", status: "completed", supplementary: true },
        { id: "2", receivedAt: "2027-01-02T08:58:00Z", status: "timed_out", supplementary: false },
      ] },
    });
    assert.equal(url, "/api/instructor/classes/c/students/e/assignments/a");
    return Response.json({ student, assignment, items: [{ lessonId: "linked", hasAttemptHistory: true }] });
  });
  const path = "/instructor/classes/:classId/students/:enrollmentId";
  const classroom = { classData: () => ({ students: [student] }), lessonName: id => id };
  await render(h(MemoryRouter, { initialEntries: ["/instructor/classes/c/students/e?from=progress"] },
    h(ClassroomContext.Provider, { value: classroom }, h(Routes, null,
      h(Route, { path, element: h(Progress) }),
      h(Route, { path: path + "/assignments/:assignmentId", element: h(StudentAssignmentPage) })))));
  assert.equal(reads.length, 2);
  assert.match(host.textContent, /Search.*Chưa hoàn thành.*—/);
  assert.doesNotMatch(host.textContent, /linked|binary/);
  const open = host.all.find(node => node["aria-label"] === "Xem chi tiết bộ thử thách, Search");
  await act(async () => open.props.onClick({ button: 0, preventDefault() {} }));
  assert.equal(reads.length, 4);
  const progress = () => host.all.find(node => node.tagName === "PROGRESS").props;
  assert.deepEqual([progress().value, progress().max], [1, 2]);
  assert.match(host.textContent.replace(/\s+/g, " "), /binary.*linked.*1 \/ 3.*Chặng 2 —/);
  completed = true;
  await act(async () => { await Promise.all([...timers].map(run => run())); });
  assert.equal(reads.length, 6);
  assert.deepEqual([progress().value, progress().max], [2, 2]);
  assert.match(host.textContent.replace(/\s+/g, " "), /85 \/ 100.*linked.*3 \/ 3.*Chặng 2 70/);
  assert.doesNotMatch(host.textContent, /Chưa hoàn thành/);
  assert.ok(button("Chưa có lượt làm, binary").props.disabled);
  await act(async () => button("Xem lịch sử lượt làm, linked").props.onClick());
  assert.equal(reads[6], "/api/instructor/classes/c/students/e/assignments/a/lessons/linked/attempts?page=0");
  const dialog = host.all.find(node => node.tagName === "DIALOG");
  assert.ok(dialog.open);
  assert.equal(dialog.all.filter(node => node.tagName === "TH").length, 3);
  assert.match(dialog.textContent, /Lịch sử làm bài – linked.*02\/01\/2027 16:01.*Đã kết thúc.*Luyện tập bổ sung.*Hết giờ.*Bài được giao/);
  assert.doesNotMatch(dialog.textContent, /Minh|Search|03\/01\/2027|Điểm bộ|Tiến độ|Trang 1|·/);
  await act(async () => {
    button("Đóng").props.onClick();
    dialog.props.onClose({ currentTarget: dialog });
  });
  assert.ok(!host.all.includes(dialog));
  assert.equal(progress().value, 2);
});

test("quiz history keeps the page while reviewing answers and retrying a failed receipt in one dialog", async t => {
  const { load, render, host, button } = await portal(t);
  const { default: Progress } = await load("features/instructor/reports/StudentProgressDetailPage.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const student = { enrollmentId: "e", userId: "u", name: "Minh", email: "minh@example.test" };
  const quiz = { id: "q", title: "Binary Search", kind: "quiz", completed: true, officialScore: 90,
    statistics: { submissions: 11 } };
  const attempt = { id: "last", submittedAt: "2027-01-02T09:01:00Z", score: 70, durationSeconds: 155 };
  const reads = [];
  let failed = true;
  t.mock.method(globalThis, "fetch", url => {
    if (url.endsWith("/progress")) return Response.json({ student, assignments: [], quizzes: [quiz] });
    if (url.endsWith("/gradebook")) return Response.json({ classId: "c", works: [quiz],
      students: [{ ...student, results: [{ id: quiz.id, completed: true, score: 90 }] }] });
    reads.push(url);
    if (url.endsWith("/attempts/last")) {
      if (failed) return Response.json({ message: "Không tải được lượt nộp" }, { status: 503 });
      return Response.json({ attempt, answers: [
        { prompt: "Question 1", outcome: "CORRECT", selectedOptions: ["A", "B"] },
        { prompt: "Question 2", outcome: "BLANK" },
      ] });
    }
    const page = Number(new URL(url, "http://localhost").searchParams.get("page"));
    const items = page ? [attempt] : Array.from({ length: 10 }, (_, id) => ({ ...attempt, id: String(id), score: 90 }));
    return Response.json({ student, quiz, attempts: { items, page, pages: 2, total: 11 } });
  });
  const classroom = { classData: () => ({ students: [student] }) };
  await render(h(MemoryRouter, { initialEntries: ["/classes/c/students/e?tab=quizzes&filter=submitted"] },
    h(ClassroomContext.Provider, { value: classroom }, h(Routes, null,
      h(Route, { path: "/classes/:classId/students/:enrollmentId", element: h(Progress) })))));
  assert.deepEqual(reads, []);
  assert.equal(button("Xem lịch sử nộp bài, Binary Search").props["aria-haspopup"], "dialog");
  await act(async () => button("Binary Search").props.onClick());
  const dialog = host.all.find(node => node.tagName === "DIALOG");
  assert.ok(dialog.open);
  assert.equal(dialog.all.filter(node => node.tagName === "TH").length, 4);
  assert.doesNotMatch(dialog.textContent, /Minh|@|Cách nộp|Điểm chính thức|Hạn \(|·/);
  await act(async () => button("Sau").props.onClick());
  const path = "/api/instructor/classes/c/students/e/quizzes/q";
  assert.deepEqual(reads, [path + "?page=0", path + "?page=1"]);
  assert.match(dialog.textContent, /02\/01\/2027 16:01.*70 \/ 100.*02:35/);
  const eye = "Xem câu trả lời, 02/01/2027 16:01";
  await act(async () => button(eye).props.onClick());
  assert.equal(reads[2], path + "/attempts/last");
  assert.match(dialog.textContent, /Không tải được lượt nộp/);
  assert.ok(button("Quay lại lịch sử"));
  failed = false;
  await act(async () => button("Thử lại").props.onClick());
  assert.match(dialog.textContent, /Question 1.*A, B.*Question 2/);
  assert.ok(!dialog.all.some(node => node.tagName === "TABLE" || node.tagName === "FOOTER"));
  const checkbox = () => dialog.all.find(node => node.tagName === "INPUT");
  await act(async () => checkbox().props.onChange({ target: { checked: true } }));
  assert.doesNotMatch(dialog.textContent, /Question 1/);
  assert.match(dialog.textContent, /Question 2/);
  await act(async () => button("Quay lại lịch sử").props.onClick());
  assert.equal(reads.at(-1), path + "?page=1");
  assert.equal(document.activeElement, button(eye));
  assert.deepEqual(host.all.filter(node => node.tagName === "DIALOG"), [dialog]);
  await act(async () => button(eye).props.onClick());
  assert.equal(checkbox().props.checked, false);
  assert.match(dialog.textContent, /Question 1/);
});

test("the personal report retries overlapping quiz changes, polls and hides a persistently mixed grade", async t => {
  const { load, render, host, timers, button } = await portal(t);
  const { default: Progress } = await load("features/instructor/reports/StudentProgressDetailPage.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const student = { enrollmentId: "e", userId: "u", name: "Minh", email: "minh@example.test" };
  const quiz = { id: "q", title: "Quiz", kind: "quiz" };
  const cutoff = "2099-01-04T17:00:00Z";
  const submittedAt = "2027-01-01T03:00:00Z";
  let reports = 0, books = 0, cancel = false, delay = false;
  t.mock.method(globalThis, "fetch", url => {
    if (url.endsWith("/gradebook")) {
      const pending = ++books === 1;
      const canceled = cancel && !delay;
      return Response.json({ classId: "c", works: [{ ...quiz, status: canceled ? "Canceled" : "Active" }],
        students: [{ ...student, results: [{ id: quiz.id, completed: !pending, dueAt: cutoff,
          submittedAt: pending ? null : submittedAt, score: pending ? null : canceled ? 0 : 85,
          reason: pending ? null : canceled ? "Đề sai" : "SUBMITTED" }] }] });
    }
    assert.equal(url, "/api/instructor/classes/c/students/e/progress");
    reports++;
    return Response.json({ student, assignments: [], quizzes: [{ ...quiz, submittedAt, cutoff, canceled: cancel,
      reason: cancel ? "Đề sai" : "SUBMITTED", completed: true, officialScore: cancel ? 0 : 85,
      reception: cancel ? "CLOSED" : "OPEN", statistics: { submissions: 1 } }] });
  });
  const classroom = { classData: () => ({ classroom: { id: "c", name: "Class" }, students: [student] }) };
  await render(h(MemoryRouter, { initialEntries: ["/classes/c/students/e?tab=quizzes"] },
    h(ClassroomContext.Provider, { value: classroom }, h(Routes, null,
      h(Route, { path: "/classes/:classId/students/:enrollmentId", element: h(Progress) })))));
  assert.equal(reports, 2);
  assert.match(host.textContent, /85 \/ 100/);
  assert.doesNotMatch(host.textContent, /Chưa hoàn thành/);
  cancel = delay = true;
  await act(async () => { await Promise.all([...timers].map(run => run())); });
  assert.equal(reports, 4);
  assert.match(host.textContent, /Kết quả vừa thay đổi/);
  assert.doesNotMatch(host.textContent, /85 \/ 100|Đã đóng/);
  delay = false;
  await act(async () => button("Tải lại").props.onClick());
  assert.equal(books, 5);
  assert.match(host.textContent, /Đã hủy/);
  assert.match(host.textContent, /Đề sai/);
  assert.match(host.textContent, /0 \/ 100/);
  assert.doesNotMatch(host.textContent, /85 \/ 100/);
});

test("a stale work page retries immediately after another recipient is added, before the next poll", async t => {
  const { load, render, host } = await portal(t);
  const { default: Progress } = await load("features/instructor/reports/StudentProgressPage.jsx");
  const quiz = { id: "q", kind: "quiz", title: "Quiz", classId: "c", status: "Active" };
  const students = ["An", "Mai"].map(name => ({ name, userId: name, enrollmentId: name, classId: "c" }));
  let reads = 0;
  t.mock.method(globalThis, "fetch", url => {
    if (url.endsWith("/state")) return Response.json({ classes: [{ id: "c", name: "Class" }], assignments: [], quizzes: [quiz], students });
    if (url.endsWith("/gradebook")) return Response.json({
      classId: "c", works: [{ ...quiz, recipientUserIds: ["An", "Mai"] }],
      students: students.map(person => ({ ...person, results: [{ id: quiz.id, completed: false, canPlay: false }] })),
    });
    assert.match(url, /quizzes\/q\/results\?/);
    const items = students.slice(0, ++reads).map(student => ({ student, quiz: {
      ...quiz, completed: false, canPlay: false, reception: "OPEN", timing: "DUE_SOON", statistics: { submissions: 0 },
    } }));
    return Response.json({ page: 0, pages: 1, total: items.length, items });
  });
  await render(h(MemoryRouter, { initialEntries: ["/progress?tab=quizzes&classId=c&workId=q"] }, h(Progress)));
  assert.equal(reads, 2);
  assert.match(host.textContent, /An.*Mai/);
  assert.match(host.textContent, /Chưa thể làm bài/);
  assert.doesNotMatch(host.textContent, /Sắp đến hạn/);
});

test("opening a receipt after cancellation or while cancellation is in flight updates all three scores together", async t => {
  const { load, render, host } = await portal(t);
  const { default: History } = await load("features/instructor/reports/StudentQuizHistoryPage.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const student = { enrollmentId: "e", userId: "u", name: "Minh", email: "minh@example.test" };
  const attempt = { id: "a", score: 200 / 3, earnedPoints: 2, maxPoints: 3, reason: "SUBMITTED" };
  const gate = Promise.withResolvers();
  let canceled = false, reads = 0, reviews = 0;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/attempts/a")) {
      reviews++;
      await gate.promise;
      return Response.json({ attempt, answers: [{ prompt: "Question", outcome: "CORRECT" }] });
    }
    assert.match(url, /quizzes\/q\?page=0$/);
    reads++;
    return Response.json({ student, className: "Class",
      quiz: { id: "q", title: "Quiz", statistics: { submissions: 1 }, canceled, completed: true,
        officialScore: canceled ? 0 : attempt.score, reason: canceled ? "Sai đề" : "SUBMITTED" },
      attempts: { page: 0, pages: 1, total: 1, items: [attempt] } });
  });
  const path = "/instructor/classes/c/students/e/quizzes/q";
  await render(h(MemoryRouter, { initialEntries: [path] }, h(ClassroomContext.Provider, { value: { classData: () => ({}) } },
    h(Routes, null, h(Route, { path: "/instructor/classes/:classId/students/:enrollmentId/quizzes/:quizId", element: h(History) })))));
  const open = () => act(async () => {
    const link = host.all.find(node => node.tagName === "A" && node["aria-label"]?.startsWith("Xem câu trả lời"));
    link.props.onClick({ button: 0, preventDefault() {} });
  });
  assert.equal(host.textContent.match(/66,67 \/ 100/g)?.length, 2);
  await open();
  assert.equal(reviews, 1);
  canceled = true;
  await act(async () => gate.resolve());
  assert.equal(reads, 2);
  assert.match(host.textContent, /Đã hủy.*Sai đề.*Question/);
  assert.equal(host.textContent.match(/0 \/ 100/g)?.length, 3);
  assert.doesNotMatch(host.textContent, /66,67/);
  await open();
  assert.equal(reads, 3);
  assert.doesNotMatch(host.textContent, /66,67/);
});

test("a second replacement submits only the newly confirmed algorithm, with a fresh scope check", async t => {
  const { load, render, host } = await portal(t);
  const { default: WorkAction } = await load("features/instructor/reports/WorkActionDialog.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const work = { id: "w", title: "Sort and graph", kind: "practice", status: "Active",
    recipientUserIds: ["u"], dueAt: "2099-01-01T17:00:00Z", stages: { bubble: [1], graph: [1] } };
  const result = { id: work.id, incidentStatus: "CONFIRMED", incidentStages: { graph: [1] },
    replacement: true, replacementStages: { bubble: [1] }, canPlay: true, dueAt: work.dueAt };
  const student = { userId: "u", name: "Mai", results: [result] };
  let changed = true, reloads = 0, closed = 0;
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.endsWith("/csrf")) return csrf();
    if (url.endsWith("/gradebook")) return Response.json({ classId: "c", works: [work], students: [changed
      ? { ...student, results: [{ ...result, replacementStages: { graph: [1] } }] } : student] });
    if (url.endsWith("/roster")) return Response.json({ classId: "c", students: [student], departures: [] });
    sent.push([url, JSON.parse(init.body)]);
    return new Response(null, { status: 204 });
  });
  await render(h(MemoryRouter, null, h(ClassroomContext.Provider, { value: { lessonName: id => id } },
    h(WorkAction, { classroom: { id: "c", name: "Class" }, action: "replacement", title: "Replacement",
      work, works: [work], students: [student], onClose: () => closed++, reload: () => reloads++ }))));
  const field = tag => host.all.find(node => node.tagName === tag);
  const submit = async () => {
    await act(async () => {
      field("INPUT").props.onChange({ target: { checked: true } });
      field("TEXTAREA").props.onChange({ target: { value: "Lỗi" } });
    });
    await act(async () => field("FORM").props.onSubmit({ preventDefault() {} }));
  };
  await submit();
  assert.match(host.textContent, /Phạm vi hoặc trạng thái bài đã thay đổi/);
  assert.equal(reloads, 1);
  assert.equal(closed, 0);
  assert.equal(sent.length, 0);
  changed = false;
  await submit();
  assert.deepEqual(sent, [["/api/instructor/assignments/w/replacement", {
    reason: "Lỗi", recipientUserIds: ["u"], stages: { graph: [1] },
  }]]);
  assert.equal(closed, 1);
  assert.equal(reloads, 2);
});

test("publishing answers warns about linked copies, rechecks personal extensions and still lets the instructor publish", async t => {
  const { load, render, host, button } = await portal(t);
  const { default: WorkAction } = await load("features/instructor/reports/WorkActionDialog.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const work = { id: "source", kind: "quiz", status: "Closed", title: "Quiz", answersPublished: false, recipientUserIds: ["u"] };
  const record = { id: work.id, questions: [{ prompt: "1 + 1", options: [{ text: "2" }, { text: "3" }] }] };
  const makeup = { ...work, id: "same", title: "Cùng nội dung", parentId: work.id, status: "Active" };
  const works = [work, makeup, { ...makeup, id: "other" }, { ...makeup, id: "closed", status: "Closed" },
    { ...makeup, id: "expired", dueAt: "2020-01-02T00:00:00Z" },
    { ...makeup, id: "unrelated", parentId: "independent" }, { ...makeup, id: "unknown" }];
  const quizzes = [record, { id: "same", questions: [{ prompt: "1 + 1", options: [{ text: "3" }, { text: "2" }] }] },
    { id: "other", questions: [{ prompt: "1 + 2" }] }];
  const students = [{ userId: "u", results: works.map(({ id }) => ({ id, canPlay: id !== work.id && id !== "expired" })) }];
  const extended = [{ userId: "u", results: students[0].results.map(result => result.id === "expired"
    ? { ...result, dueAt: "2099-01-02T00:00:00Z", canPlay: true } : result) }];
  const writes = [];
  let latest = extended;
  let refreshes = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.endsWith("/csrf")) return csrf();
    if (url.endsWith("/gradebook")) return Response.json({ classId: "c", works, students: latest });
    writes.push([url, init.method, JSON.parse(init.body)]);
    return Response.json({ ...record, answersPublished: true });
  });
  await render(h(MemoryRouter, null, h(ClassroomContext.Provider, { value: { classData: () => ({ quizzes }) } },
    h(WorkAction, { classroom: { id: "c", name: "Class" }, action: "publish", title: "Công bố đáp án",
      work, works, record, students, onClose() {}, onAnswerChange() {}, reload: () => refreshes++ }))));
  assert.match(host.textContent, /#same.*trùng đề/);
  assert.match(host.textContent, /#unknown.*chưa đối chiếu/);
  assert.doesNotMatch(host.textContent, /#other|#closed|#unrelated|#expired/);
  const submit = () => act(async () => host.all.find(node => node.tagName === "FORM").props.onSubmit({ preventDefault() {} }));
  await submit();
  assert.equal(refreshes, 1);
  assert.match(host.textContent, /Phạm vi hoặc trạng thái bài đã thay đổi/);
  assert.deepEqual(writes, []);
  latest = students;
  assert.equal(button("Vẫn công bố").props.disabled, false);
  await submit();
  assert.deepEqual(writes, [["/api/instructor/quizzes/source/answers", "PUT", { published: true }]]);
});

test("the cancel dialog stays open on a prerequisite conflict and shows which makeup is affected", async t => {
  const { load, render, host } = await portal(t);
  const { default: WorkAction } = await load("features/instructor/reports/WorkActionDialog.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const work = { id: "first", parentId: "game", title: "Bubble", kind: "practice", status: "Closed",
    recipientUserIds: ["u"], stages: { bubble: [1] } };
  const works = [work, { ...work, id: "second", status: "Active", stages: { bubble: [3] } }];
  let closed = 0, refreshed = 0, writes = 0;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/csrf")) return csrf();
    if (url.endsWith("/gradebook")) return Response.json({ classId: "c", works, students: [] });
    assert.equal(url, "/api/instructor/assignments/first/cancel");
    writes++;
    return Response.json({ message: "Hủy đợt này sẽ khóa chặng của đợt bù đang mở (#second)." }, { status: 409 });
  });
  await render(h(MemoryRouter, null, h(ClassroomContext.Provider, { value: { lessonName: id => id } },
    h(WorkAction, { classroom: { id: "c", name: "Class" }, work, works, students: [], action: "cancel", title: "Cancel",
      onClose: () => closed++, reload: () => refreshed++ }))));
  const field = tag => host.all.find(node => node.tagName === tag);
  assert.match(host.textContent, /chặng tiên quyết/);
  await act(async () => field("TEXTAREA").props.onChange({ target: { value: "Lỗi" } }));
  await act(async () => field("FORM").props.onSubmit({ preventDefault() {} }));
  assert.match(host.textContent, /sẽ khóa chặng.*#second/);
  assert.deepEqual([closed, refreshed, writes], [0, 1, 1]);
  assert.equal(field("TEXTAREA").props.value, "");
});

test("the maintenance preview reads the latest number of open deliveries for this algorithm", async t => {
  const { load, render, host, button } = await portal(t, "admin");
  const { default: Form } = await load("features/admin/lessons/LessonConfigurationForm.jsx");
  const lesson = { id: "bubble", name: "Bubble", config: { timeLimit: 300 }, status: "Publish", openAssignmentCount: 0 };
  let count = 1;
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url, "/api/admin/algorithms");
    if (count == null) throw new Error("Offline");
    return Response.json([{ id: "graph", openAssignmentCount: 99 }, { ...lesson, openAssignmentCount: count }]);
  });
  await render(h(Form, { lesson }));
  const field = tag => host.all.find(node => node.tagName === tag);
  const preview = () => act(async () => field("FORM").props.onSubmit({ preventDefault() {} }));
  await act(async () => field("SELECT").props.onChange({ target: { value: "Unpublished" } }));
  for (count of [1, 0, null]) {
    await preview();
    const content = field("DIALOG").textContent;
    if (count == null) assert.match(content, /Chưa cập nhật được số bộ/);
    else assert.match(content, new RegExp("Số bộ thử thách đang mở có bài này\\s*·\\s*" + count));
    assert.doesNotMatch(content, /99/);
    assert.equal(field("SELECT").props.value, "Unpublished");
    await act(async () => button("Hủy").props.onClick());
  }
});

test("the question route keeps an archived canceled quiz visible as historical data", async t => {
  const { load, render, host } = await portal(t);
  const { default: Quiz } = await load("features/instructor/quizzes/QuizDetailPage.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const classroom = { id: "c", name: "Class" };
  const quiz = { id: "q", classId: classroom.id, title: "Quiz", status: "Canceled", archivedAt: "2027-04-03" };
  t.mock.method(globalThis, "fetch", url => {
    assert.equal(url, "/api/instructor/classes/c/quizzes/q/results/questions");
    return Response.json({ submissions: 1, manualSubmissions: 1, automaticSubmissions: 0, questions: [
      { questionId: "one", prompt: "Question", correct: 1, comparable: 1, incorrect: 0, blank: 0, unknown: 0 },
    ] });
  });
  await render(h(MemoryRouter, { initialEntries: ["/classes/c/quizzes/q?tab=questions"] },
    h(ClassroomContext.Provider, { value: { classData: () => ({ classroom, quizzes: [quiz] }) } }, h(Routes, null,
      h(Route, { path: "/classes/:classId/quizzes/:quizId", element: h(Quiz) })))));
  assert.match(host.textContent, /Đã hủy/);
  assert.match(host.textContent, /chỉ dùng để tra cứu/);
  assert.match(host.textContent, /1\/1 · 100%/);
  assert.doesNotMatch(host.textContent, /lượt nộp hợp lệ|Đã lưu trữ/);
});

test("instructor and administrator lists show only the makeup scope and preserve cancellation after archival", async t => {
  const { load, render, host } = await portal(t);
  const { default: Deliveries } = await load("features/instructor/assignments/AssignmentDeliveryTable.jsx");
  const { ClassroomContext } = await load("features/instructor/workspace/useClassrooms.js");
  const { default: Details } = await load("features/admin/classrooms/ClassroomDetailsPanel.jsx");
  const { getQuizStatusLabel } = await load("features/instructor/quizzes/quizStatus.js");
  const classroom = { id: "c", name: "Class" };
  const makeup = { id: "fix", classId: "c", parentId: "source", title: "Practice", recipientCount: 2,
    status: "Canceled", archivedAt: "2026-01-01T01:00:00Z", lessonIds: ["bubble"],
    lessonConfigs: { bubble: { stages: [{ stage: 3, timeLimitSeconds: 95 }] }, "graph-basics": { difficulty: "easy" } } };
  const check = () => {
    assert.match(host.textContent, /Bù cho bài.*source/);
    assert.match(host.textContent, /Khó \(95 s\)/);
    assert.match(host.textContent, /Đã hủy/);
    assert.doesNotMatch(host.textContent, /graph-basics|Đã lưu trữ/);
  };
  await render(h(MemoryRouter, null, h(ClassroomContext.Provider, { value: { lessonName: () => "Bubble Sort" } },
    h(Deliveries, { classroom, pagination: { items: [makeup], pages: 1, page: 0 } }))));
  check();
  assert.match(host.textContent, /Mục thực hành\s*1/);
  assert.equal(getQuizStatusLabel(makeup), "Đã hủy");
  assert.equal(getQuizStatusLabel({ ...makeup, status: "Closed" }), "Đã lưu trữ");
  t.mock.method(globalThis, "fetch", url => Response.json(url.endsWith("/challenge-sets") ? [makeup] : []));
  await render(h(Details, { classroom, onClose() {} }));
  check();
  assert.match(host.textContent, /Số bài\s*1/);
});
