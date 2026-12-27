import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCurriculum } from "../src/shared/curriculum/curriculumCatalog.js";
import { english } from "../src/preferences/english.js";
import { filterStudents } from "../src/features/instructor/reports/filterStudents.js";
import { classroomLabels } from "../src/features/instructor/classrooms/classroomLabels.js";
import { workOptions } from "../src/features/instructor/reports/workOptions.js";
import { refreshOnFocus } from "../src/features/instructor/workspace/refreshOnFocus.js";
import { buildClassIndex } from "../src/features/instructor/workspace/classIndex.js";
import {
  csvCell,
  exportPreview,
  exportStudentRows,
  loadStudentResults,
} from "../src/features/instructor/reports/studentResultsExport.js";

test("class lookups preserve enrollments, archived work and API order without rescanning unrelated records", () => {
  const classes = [{ id: "a" }, { id: "b", archivedAt: "2026-01-01" }];
  let reads = 0;
  const students = ["a", "b", "missing", "a"].map((id, index) => ({
    id: index, get classId() { reads++; return id; },
  }));
  const assignments = [{ classId: "b", status: "Draft" }, { classId: "a", archivedAt: "2026-01-01" }];
  const quizzes = [{ classId: "b" }];
  const index = buildClassIndex({ classes, students, assignments, quizzes });
  assert.deepEqual(index.activeClasses, [classes[0]]);
  assert.equal(index.enrollmentCount, 3);
  assert.deepEqual(index.classData("a").students, [students[0], students[3]]);
  assert.equal(index.classData("a").assignments[0], assignments[1]);
  assert.equal(index.classData("b").quizzes[0], quizzes[0]);
  assert.deepEqual(index.classData("missing").students, []);
  assert.equal(reads, students.length);
  const refreshed = buildClassIndex({ classes, students: [], assignments, quizzes });
  assert.equal(refreshed.classData("a").students.length, 0);
  assert.equal(index.classData("a").students.length, 2);
});

test("each export reads the latest submissions for its own class or all classes", async (t) => {
  const classes = [{ id: "a", name: "Sorting" }, { id: "b", name: "Queues" }];
  const students = [
    { name: "An", classId: "a", score: null, quizzesSubmitted: 0 },
    { name: "Bình", classId: "b", score: 80, quizzesSubmitted: 1 },
  ];
  const calls = [];
  t.mock.method(globalThis, "fetch", async path => {
    calls.push(path);
    return Response.json({ students, classes });
  });
  const preview = t.mock.fn();
  const before = JSON.parse(await loadStudentResults("", "JSON", undefined, preview));
  assert.equal(preview.mock.calls[0].arguments[0].count, 2);
  assert.equal(before.classId, null);
  assert.deepEqual(before.students.map(s => s.quizzesSubmitted), [0, 1]);
  students[0] = { ...students[0], score: 100, quizzesSubmitted: 1 };
  assert.equal(await loadStudentResults("a", "CSV", undefined, preview), exportStudentRows([students[0]], classes));
  assert.deepEqual(preview.mock.calls[1].arguments[0], { classId: "a", classroom: classes[0], count: 1, classCount: 1 });
  const after = JSON.parse(await loadStudentResults("a", "JSON"));
  assert.deepEqual(after.students, [{ ...students[0], className: "Sorting" }]);
  assert.equal(after.classId, "a");
  assert.deepEqual(calls, [
    "/api/instructor/student-results", "/api/instructor/student-results?classId=a", "/api/instructor/student-results?classId=a",
  ]);
  await assert.rejects(loadStudentResults("removed", "CSV"), /Lớp không khả dụng/);
  students.length = 0;
  await assert.rejects(loadStudentResults("a", "JSON", undefined, preview), /Chưa có dữ liệu/);
  assert.equal(preview.mock.calls[2].arguments[0].count, 0);
});

test("an empty export overrides a stale roster without claiming a file was downloaded", async t => {
  const classroom = { id: "math", name: "Math" };
  const scope = { selected: classroom.id, classes: [classroom], rows: [{ classId: classroom.id }], classroom };
  t.mock.method(globalThis, "fetch", async () => Response.json({ classes: [classroom], students: [] }));

  let empty;
  await assert.rejects(loadStudentResults(scope.selected, "CSV", undefined, report => {
    empty = { ...report, classes: scope.classes };
  }),
    /Chưa có dữ liệu/);
  const initial = exportPreview(scope, "CSV", null, empty);
  assert.equal(initial.count, 0);
  assert.equal(initial.exported, false);
  const last = { classId: classroom.id, format: "CSV", count: 3 };
  const preview = exportPreview(scope, "CSV", last, empty);
  assert.equal(preview.count, 0);
  assert.equal(preview.previousCount, 3);
  assert.equal(preview.exported, false);
  assert.equal(exportPreview(scope, "JSON", last, empty).previousCount, null);
  assert.equal(exportPreview({ ...scope, selected: "" }, "CSV", last, empty).count, 1);
  assert.equal(exportPreview({ ...scope, classes: [{ ...classroom }] }, "CSV", null, empty).count, 1);
  assert.equal(exportPreview({ ...scope, classes: [], rows: [] }, "CSV", last, empty).count, 0);
});

test("a focus refresh cannot replace a completed export count or carry it to another scope", async t => {
  const classroom = { id: "math", name: "Math" };
  const students = ["An", "Bình"].map(name => ({ classId: classroom.id, name }));
  let respond;
  t.mock.method(globalThis, "fetch", () => new Promise(resolve => { respond = resolve; }));
  let snapshot;
  const pending = loadStudentResults("math", "CSV", undefined, report => { snapshot = report; });
  const refreshed = { selected: "math", classes: [{ ...classroom }], rows: [students[0]], classroom };
  respond(Response.json({ classes: [classroom], students }));
  const csv = await pending;
  const lastExport = { ...snapshot, format: "CSV" };
  const preview = exportPreview(refreshed, "CSV", lastExport);
  assert.equal(preview.exported, true);
  assert.equal(preview.count, csv.split("\r\n").length - 1);
  assert.equal(exportPreview({ ...refreshed, classes: [{ ...classroom }] }, "CSV", lastExport).count, 2);
  assert.equal(exportPreview(refreshed, "JSON", lastExport).count, 1);
  assert.equal(exportPreview({ ...refreshed, selected: "" }, "CSV", lastExport).exported, false);
  assert.equal(exportPreview({ ...refreshed, invalid: true }, "CSV", lastExport).exported, false);
});

test("focus refreshes only the currently mounted report", () => {
  const target = new EventTarget();
  const requests = [];
  const unmount = refreshOnFocus(() => requests.push("first"), target);
  target.dispatchEvent(new Event("focus"));
  unmount();
  const cleanup = refreshOnFocus(() => requests.push("second"), target);
  target.dispatchEvent(new Event("focus"));
  cleanup();
  target.dispatchEvent(new Event("focus"));
  assert.deepEqual(requests, ["first", "second"]);
});

test("a reused class name stays distinct in work filters and the CSV", () => {
  const classes = [{ id: "old", name: "A", archivedAt: "2026-01-15" }, { id: "current", name: "A" }];
  const labels = classroomLabels(classes);
  const works = classes.map(({ id }) => ({ id: "quiz-" + id, classId: id, title: "Search" }));
  const options = workOptions(works, labels);
  assert.match(options[0].classroom, /Đã lưu trữ.*old/);
  assert.equal(options[1].classroom, "A · current");
  const rows = classes.map(({ id }) => ({ name: "An", email: "a@test.local", classId: id }));
  const [, old, active] = exportStudentRows(rows, classes).split("\r\n");
  assert.match(old, /"old"$/);
  assert.match(active, /"current"$/);
});

test("a legacy export re-reads state on 404 and never reuses a removed classroom", async t => {
  const classes = [{ id: "a", name: "Math" }, { id: "b", name: "Arts" }];
  const students = [{ classId: "a", name: "An" }, { classId: "b", name: "Bình" }];
  const requests = [];
  t.mock.method(globalThis, "fetch", async path => {
    requests.push(path);
    if (path === "/api/instructor/state") return Response.json({ classes, students });
    return Response.json({ message: "Not found" }, { status: 404 });
  });
  const report = JSON.parse(await loadStudentResults("a", "JSON"));
  assert.deepEqual(report.students, [{ classId: "a", name: "An", className: "Math" }]);
  classes.shift();
  await assert.rejects(loadStudentResults("a", "CSV"), /Lớp không khả dụng/);
  assert.deepEqual(requests, [
    "/api/instructor/student-results?classId=a", "/api/instructor/state",
    "/api/instructor/student-results?classId=a", "/api/instructor/state",
  ]);
});

test("an unavailable instructor state fails export instead of using an old report", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({message: "Busy"}, {status: 503}));
  await assert.rejects(loadStudentResults("a", "CSV"), /Busy/);
  assert.equal(fetch.mock.callCount(), 1);
});

test("instructor resolves lessons from the backend curriculum, including Matrix", () => {
  const backendCatalog = process.env.BACKEND_CURRICULUM_PATH
    ? resolve(process.env.BACKEND_CURRICULUM_PATH)
    : [
        "../../../AlgoVenture_Backend/src/main/resources/curriculum.json",
        "../../../Backend/src/main/resources/curriculum.json",
        "../../../../Backend_AlgoVenture/AlgoVenture_Backend/src/main/resources/curriculum.json",
        "../../backend/src/main/resources/curriculum.json",
      ].map((path) => new URL(path, import.meta.url)).find((path) => existsSync(path));
  assert.ok(backendCatalog, "Backend curriculum not found. Set BACKEND_CURRICULUM_PATH to curriculum.json.");
  const backend = JSON.parse(readFileSync(backendCatalog, "utf8"));
  const { topics, lessonName } = createCurriculum(backend);
  const ids = topics.flatMap((topic) => topic.lessons.map(([id]) => id));
  const legacyIds = ["stack", "queue", "tree-traversal", "bst"];
  assert.deepEqual(topics, backend, "Portal must use the backend topic metadata, lesson labels and order");
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 36);
  assert.deepEqual(ids.filter((id) => legacyIds.includes(id)), []);
  assert.deepEqual(topics.map(({ label }) => label), ["Array", "Linked List", "Stack", "Queue", "Tree", "Graph"]);
  assert.deepEqual(topics.find(({ id }) => id === "array").lessons.map(([id]) => id), [
    "bubble", "selection", "insertion", "merge", "quick", "linear", "binary",
    "matrix", "matrix-transpose", "matrix-spiral", "matrix-bfs", "matrix-dfs",
  ]);
  assert.equal(lessonName("matrix-bfs"), "BFS trên lưới");
  assert.equal(lessonName("stack"), "stack");
  for (const id of ['stack-push', 'stack-pop', 'stack-peek', 'stack-mixed', 'queue-enqueue', 'queue-dequeue', 'queue-peek', 'queue-mixed', 'tree-dfs', 'tree-bfs'])
    assert.ok(ids.includes(id), `Missing curriculum lesson: ${id}`);
});
test("CSV escapes Unicode and quotes, neutralizes formulas and keeps missing scores empty", () => {
  assert.equal(csvCell("=1+1"), '"\'=1+1"');
  for (const value of ["  =1+1", "\n@SUM(1)", "＋1+1"])
    assert.equal(csvCell(value), '"\'' + value + '"');
  const csv = exportStudentRows(
    [
      {
        name: 'Nguyễn, "An"',
        email: "an@example.com",
        classId: "c",
        score: null,
      },
    ],
    [{ id: "c", name: "Sorting" }],
  );
  assert(csv.startsWith("\uFEFF"));
  assert(csv.includes('"Nguyễn, ""An"""'));
  assert(!csv.includes("undefined"));
  assert(csv.includes("Sorting"));
});

test("CSV translates the headers and retains the original student and class data", () => {
  const rows = [{ name: "Nguyễn An", email: "an@example.com", classId: "c", score: 0 }];
  const classes = [{ id: "c", name: "Lớp thử nghiệm" }];
  const [header, row] = exportStudentRows(rows, classes, (label) => english[label] ?? label).split("\r\n");
  assert.equal(header, '\uFEFF"Full name","Email","Class","Quiz score / 100","Quizzes submitted","Practice items completed","Practice items assigned","Progress (%)","Class ID"');
  assert.equal(row, exportStudentRows(rows, classes).split("\r\n")[1]);
});

test("progress search matches Vietnamese names and emails and keeps duplicate enrollments", () => {
  const an = { name: "Nguyễn An", email: "an@example.test", classId: "a" };
  const secondEnrollment = { ...an, classId: "b" };
  const rows = [an, { name: "Nguyễn Bình", email: "binh@example.test", classId: "a" }, secondEnrollment];

  assert.deepEqual(filterStudents(rows, "  NGUYỄN AN  "), [an, secondEnrollment]);
  assert.deepEqual(filterStudents(rows, "AN@EXAMPLE.TEST"), [an, secondEnrollment]);
  assert.deepEqual(filterStudents(rows, "missing@example.test"), []);
  assert.equal(filterStudents(rows, "  "), rows);
});

test("CSV preserves a scored zero, a missing score and the class of each enrollment", () => {
  const learner = { name: "An", email: "an@example.test", completedLessons: 0, assignedLessons: 1, progressPercent: 0 };
  const rows = [
    { ...learner, classId: "a", score: 0, quizzesSubmitted: 1 },
    { ...learner, classId: "b", score: null, quizzesSubmitted: 0 },
  ];
  const classes = [{ id: "b", name: "Lớp B" }, { id: "a", name: "Lớp A" }];

  assert.deepEqual(exportStudentRows(rows, classes).split("\r\n").slice(1), [
    '"An","an@example.test","Lớp A","0","1","0","1","0","a"',
    '"An","an@example.test","Lớp B","","0","0","1","0","b"',
  ]);
});
