import test from "node:test";
import assert from "node:assert/strict";
import { invalidatePortalSession } from "../src/api/apiClient.js";
import { listClassrooms } from "../src/features/admin/classrooms/adminClassroomService.js";
import { getAssignmentResults, getQuizResults } from "../src/features/instructor/reports/progressService.js";
import { getInstructorState, saveClassroom } from "../src/features/instructor/workspace/instructorWorkspaceService.js";
import { watchWorkspaceFocus } from "../src/features/instructor/workspace/watchWorkspaceFocus.js";

test("class management loads a page with instructor names without listing accounts", async (t) => {
  const page = { items: [{ id: "c1", instructorName: "Mai" }], pages: 3, page: 1, total: 21 };
  const calls = [];
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push(url);
    assert.equal(options.signal, controller.signal);
    return Response.json(page);
  });
  assert.deepEqual(await listClassrooms(1, controller.signal), page);
  assert.deepEqual(calls, ["/api/admin/classes?page=1&size=10"]);
});

test("a legacy classes array still paginates locally and shows the instructor", async (t) => {
  const rows = Array.from({ length: 11 }, (_, id) => ({ id, instructorId: "i" }));
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.endsWith("/users") ? [{ id: "i", name: "An" }] : rows));
  assert.deepEqual(await listClassrooms(1), {
    items: [{ ...rows[10], instructorName: "An" }], page: 1, pages: 2, total: 11,
  });
});

test("concurrent workspace refreshes share reads but later refreshes fetch again", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    return Response.json(url.endsWith("/state") ? { classes: [] } : []);
  });
  const workspaces = await Promise.all([getInstructorState(), getInstructorState(), getInstructorState()]);
  assert.deepEqual(calls, ["/api/instructor/state", "/api/instructor/curriculum", "/api/instructor/assignment-templates"]);
  for (const workspace of workspaces)
    assert.deepEqual(workspace, { classes: [], topics: [], assignmentTemplates: [] });
  await getInstructorState();
  assert.equal(calls.length, 6);
});

test("reads pending during a write or a session change are never reused", async (t) => {
  const batches = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/csrf")) return Response.json({ token: "test", headerName: "X-CSRF" });
    if (options.method !== "GET") return Response.json({ id: "new" });
    return new Promise((resolve) => batches.push((id) => resolve(Response.json({ id }))));
  });
  const initial = getInstructorState();
  await saveClassroom({ name: "A" });
  const afterSave = getInstructorState();
  assert.equal(batches.length, 6);
  batches.slice(0, 3).forEach((send) => send("old"));
  await initial;
  const concurrent = getInstructorState();
  assert.equal(batches.length, 6);
  invalidatePortalSession();
  const nextSession = getInstructorState();
  assert.equal(batches.length, 9);
  const failures = [afterSave, concurrent].map((read) => assert.rejects(read, { name: "AbortError" }));
  batches.slice(3, 6).forEach((send) => send("previous"));
  await Promise.all(failures);
  const joined = getInstructorState();
  assert.equal(batches.length, 9);
  batches.slice(6).forEach((send) => send("current"));
  assert.equal((await nextSession).id, "current");
  assert.equal((await joined).id, "current");
});

test("focus and visibility changes collapse into one refresh and stop when hidden or unmounted", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  globalThis.window = new EventTarget();
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const refresh = t.mock.fn();
  const dispose = watchWorkspaceFocus(refresh);
  window.dispatchEvent(new Event("focus"));
  document.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(4_999);
  assert.equal(refresh.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(refresh.mock.callCount(), 1);
  window.dispatchEvent(new Event("focus"));
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(30_000);
  assert.equal(refresh.mock.callCount(), 1);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("focus"));
  t.mock.timers.tick(250);
  assert.equal(refresh.mock.callCount(), 2);
  window.dispatchEvent(new Event("focus"));
  dispose();
  window.dispatchEvent(new Event("focus"));
  t.mock.timers.tick(30_000);
  assert.equal(refresh.mock.callCount(), 2);
});

test("typing a report search sends only the final query and aborts obsolete network work", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    calls.push(url);
    return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
  });
  const first = new AbortController();
  const early = assert.rejects(getQuizResults("a", "b", 0, "t", first.signal), { name: "AbortError" });
  t.mock.timers.tick(250);
  first.abort();
  await early;
  const last = new AbortController();
  const query = assert.rejects(getAssignmentResults("a", "b", 0, "t m", last.signal), { name: "AbortError" });
  t.mock.timers.tick(299);
  assert.equal(calls.length, 0);
  t.mock.timers.tick(1);
  await Promise.resolve();
  assert.deepEqual(calls, ["/api/instructor/classes/a/assignments/b/results?page=0&q=t+m"]);
  last.abort();
  await query;
});
