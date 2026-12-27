import test from "node:test";
import assert from "node:assert/strict";
import { actionLabel } from "../src/features/admin/recordLabels.js";
import { getAdminAuditLog } from "../src/features/admin/analytics/adminAnalyticsService.js";

test("audit codes keep friendly Vietnamese and English labels", () => {
  assert.equal(actionLabel("assignment.deliver"), "Giao bộ thử thách");
  assert.equal(actionLabel("assignment.deliver", (_vi, en) => en), "Deliver challenge set");
  assert.equal(actionLabel("classroom.lock", (_vi, en) => en), "Administrator archived a classroom");
  assert.equal(actionLabel("user.lock", (_vi, en) => en), "Lock account");
  assert.equal(actionLabel("user.deactivate", (_vi, en) => en), "Deactivate account");
  assert.equal(actionLabel("future_action.doThing", (_vi, en) => en), "Action: Future action do Thing");
  assert.equal(actionLabel("toString", (_vi, en) => en), "Action: To String");
  assert.equal(actionLabel("__proto__", (_vi, en) => en), "Action: Proto");
  assert.equal(actionLabel(null), "Thao tác: Chưa xác định");
});

test("audit pagination requests ten events and preserves the applied filters", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(new URL(url, "http://localhost"));
    return Response.json({ events: [], hasNext: false });
  });
  const dates = { fromDate: "2026-12-01", toDate: "2026-12-04" };
  for (const page of [0, 1, 2]) {
    await getAdminAuditLog(page, { ...dates, query: "doi vai tro", kind: "user.role_change" });
    const request = requests[page];
    assert.equal(request.pathname, "/api/admin/audit-logs");
    assert.deepEqual(Object.fromEntries(request.searchParams), {
      page: String(page), size: "10", ...dates, q: "doi vai tro", kind: "user.role_change", matchingKinds: "user.role_change",
    });
  }
  assert.equal(requests.length, 3);
});
