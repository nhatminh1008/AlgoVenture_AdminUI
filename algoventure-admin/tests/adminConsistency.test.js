import test from "node:test";
import assert from "node:assert/strict";
import { exportAuditLog, getInteractionLog } from "../src/features/admin/analytics/adminAnalyticsService.js";
import { listClassrooms } from "../src/features/admin/classrooms/adminClassroomService.js";
import { listFeatureFlags, updateFeatureFlag } from "../src/features/admin/feature-flags/featureFlagService.js";
import { featureTitles } from "../src/features/admin/feature-flags/featureLabels.js";
import { roleDependencies } from "../src/features/admin/users/userService.js";
import { actionLabels } from "../src/features/admin/recordLabels.js";

test("admin hides the retired difficulty toggle on load and after saving AI practice", async (t) => {
  const writes = [];
  const extra = { id: "future-flag", title: "New feature", enabled: true };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "/api/auth/csrf") return Response.json({ headerName: "X-CSRF", token: "fixture" });
    if (init.method === "PUT") writes.push([url, init.method, JSON.parse(init.body)]);
    return Response.json([{ id: "adaptive", enabled: false }, { id: "practice", enabled: init.method === "PUT" }, extra]);
  });
  assert.deepEqual(await listFeatureFlags(), [{ id: "practice", enabled: false }, extra]);
  assert.deepEqual(await updateFeatureFlag("practice", true), [{ id: "practice", enabled: true }, extra]);
  assert.deepEqual(writes, [
    ["/api/admin/features/practice", "PUT", { enabled: true }],
  ]);
  for (const language of [0, 1]) {
    assert.equal(new Set(Object.values(featureTitles).map((pair) => pair[language])).size, 7);
    assert.notEqual(actionLabels["classroom.archive"][language], actionLabels["classroom.lock"][language]);
  }
});

test("audit export keeps filters on every page and drops duplicate events at the boundary", async (t) => {
  const requests = [];
  const filters = { query: "đổi vai trò", kind: "user.role_change", fromDate: "2026-12-01", toDate: "2026-12-05" };
  t.mock.method(globalThis, "fetch", async (url) => {
    const request = new URL(url, "http://localhost");
    assert.equal(request.pathname, "/api/admin/audit-logs");
    requests.push(Object.fromEntries(request.searchParams));
    return Response.json(requests.length === 1
      ? { events: [{ id: "a" }, { id: "b" }], hasNext: true }
      : { events: [{ id: "b" }, { id: "c" }], hasNext: false });
  });
  const report = await exportAuditLog(filters);
  assert.deepEqual(report.filters, filters);
  assert.deepEqual(report.events.map((event) => event.id), ["a", "b", "c"]);
  assert.deepEqual(requests, ["0", "1"].map((page) => ({
    page, size: "50", fromDate: filters.fromDate, toDate: filters.toDate,
    q: filters.query, kind: filters.kind, matchingKinds: filters.kind,
  })));
});

test("audit export stops when a page repeats without progress", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ events: [{ id: "a" }], hasNext: true }));
  await assert.rejects(exportAuditLog({}), /nhật ký/);
});

test("admin loads paged classes, game interactions and only the selected account's classes", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(url);
    return Response.json([]);
  });
  await listClassrooms(2);
  await getInteractionLog(1);
  await roleDependencies("test/key");
  assert.deepEqual(requests, [
    "/api/admin/classes?page=2&size=10",
    "/api/admin/interaction-logs?page=1&size=10",
    "/api/admin/users/test%2Fkey/role-dependencies",
  ]);
});
