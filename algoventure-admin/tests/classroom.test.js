import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCurriculum } from "../src/shared/curriculum/curriculumCatalog.js";
import { filterStudents } from "../src/features/instructor/reports/filterStudents.js";
import { classroomLabels } from "../src/features/instructor/classrooms/classroomLabels.js";
import { workOptions } from "../src/features/instructor/reports/workOptions.js";
import { refreshOnFocus } from "../src/features/instructor/workspace/refreshOnFocus.js";
import { buildClassIndex } from "../src/features/instructor/workspace/classIndex.js";
import { finalGradeFile } from "../src/features/instructor/reports/studentResultsExport.js";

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

test("one finalized file is downloaded unchanged across roster mutations and new tabs", async t => {
  const paths = [];
  const sheet = new TextEncoder().encode('\uFEFF"Name","Quiz 1","Quiz 2"\r\n"Nguyễn, ""An""","0",""');
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/auth/csrf") return Response.json({ headerName: "X-CSRF", token: "test" });
    paths.push([path, options.method]);
    if (options.method === "POST") {
      assert.deepEqual(JSON.parse(options.body), {});
      return new Response(null, { status: 204 });
    }
    return new Response(sheet);
  });
  await assert.rejects(finalGradeFile("", true), /chọn lớp/);
  const first = await finalGradeFile("class A", true);
  const reloaded = await finalGradeFile("class A");
  assert.deepEqual(new Uint8Array(await first.arrayBuffer()), sheet);
  assert.deepEqual(new Uint8Array(await reloaded.arrayBuffer()), sheet);
  assert.deepEqual(paths, ["POST", "GET", "GET"].map(method => ["/api/instructor/classes/class%20A/export", method]));
});

test("missing snapshots never fall back to a fresh roster or another class", async t => {
  const paths = [];
  t.mock.method(globalThis, "fetch", async path => {
    paths.push(path);
    return Response.json({ message: "Missing" }, { status: 404 });
  });
  await assert.rejects(finalGradeFile("a"), /Missing/);
  assert.deepEqual(paths, ["/api/instructor/classes/a/export"]);
});

test("a failed download after finalization can retry without creating another export", async t => {
  const methods = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/auth/csrf") return Response.json({headerName: "X-CSRF", token: "test"});
    methods.push(options.method);
    if (options.method === "POST") return Response.json({exportedAt: "2026-01-01"});
    if (methods.length === 2) throw new Error("offline");
    return new Response("original");
  });
  await assert.rejects(finalGradeFile("a", true));
  assert.equal(await (await finalGradeFile("a")).text(), "original");
  assert.deepEqual(methods, ["POST", "GET", "GET"]);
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

test("a reused class name stays distinct in work and export filters", () => {
  const classes = [{ id: "old", name: "A", archivedAt: "2026-01-15" }, { id: "current", name: "A" }];
  const labels = classroomLabels(classes);
  const works = classes.map(({ id }) => ({ id: "quiz-" + id, classId: id, title: "Search" }));
  const options = workOptions(works, labels);
  assert.match(options[0].classroom, /Đã lưu trữ.*old/);
  assert.equal(options[1].classroom, "A · current");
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
test("progress search matches Vietnamese names and emails and keeps duplicate enrollments", () => {
  const an = { name: "Nguyễn An", email: "an@example.test", classId: "a" };
  const secondEnrollment = { ...an, classId: "b" };
  const rows = [an, { name: "Nguyễn Bình", email: "binh@example.test", classId: "a" }, secondEnrollment];

  assert.deepEqual(filterStudents(rows, "  NGUYỄN AN  "), [an, secondEnrollment]);
  assert.deepEqual(filterStudents(rows, "AN@EXAMPLE.TEST"), [an, secondEnrollment]);
  assert.deepEqual(filterStudents(rows, "missing@example.test"), []);
  assert.equal(filterStudents(rows, "  "), rows);
});
