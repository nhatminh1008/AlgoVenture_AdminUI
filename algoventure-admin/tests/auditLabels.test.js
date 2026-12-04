import test from "node:test";
import assert from "node:assert/strict";
import { actionLabel } from "../src/features/admin/recordLabels.js";
import { getAdminLog } from "../src/features/admin/analytics/adminAnalyticsService.js";

test("audit codes keep friendly Vietnamese and English labels", () => {
  assert.equal(actionLabel("assignment.deliver"), "Giao bộ thử thách");
  assert.equal(actionLabel("assignment.deliver", (_vi, en) => en), "Deliver challenge set");
  assert.equal(actionLabel("classroom.lock", (_vi, en) => en), "Archive classroom");
  assert.equal(actionLabel("user.lock", (_vi, en) => en), "Lock account");
  assert.equal(actionLabel("user.deactivate", (_vi, en) => en), "Deactivate account");
  assert.equal(actionLabel("future_action.doThing", (_vi, en) => en), "Action: Future action do Thing");
  assert.equal(actionLabel("toString", (_vi, en) => en), "Action: To String");
  assert.equal(actionLabel("__proto__", (_vi, en) => en), "Action: Proto");
  assert.equal(actionLabel(null), "Thao tác: Chưa xác định");
});

test("log search sends matching localized labels and the applied filters to the active endpoint", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(new URL(url, "http://localhost"));
    return Response.json({ events: [], hasNext: false });
  });
  const dates = { fromDate: "2026-12-01", toDate: "2026-12-04" };
  await getAdminLog("activity", 1, { ...dates, query: "doi vai tro", kind: "user.role_change" });
  await getAdminLog("interaction", 0, { ...dates, query: "bat dau", kind: "started" });
  assert.equal(requests[0].pathname, "/api/admin/audit-logs");
  assert.equal(requests[1].pathname, "/api/admin/interaction-logs");
  assert.deepEqual(Object.fromEntries(requests[0].searchParams), {
    page: "1", ...dates, q: "doi vai tro", kind: "user.role_change", matchingKinds: "user.role_change",
  });
  assert.deepEqual(requests[1].searchParams.getAll("matchingKinds"), ["started", "stage"]);
});
