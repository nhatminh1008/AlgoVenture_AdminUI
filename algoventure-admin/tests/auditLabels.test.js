import test from "node:test";
import assert from "node:assert/strict";
import { actionLabel, statusLabels } from "../src/features/admin/recordLabels.js";
import { getAdminAuditLog } from "../src/features/admin/analytics/adminAnalyticsService.js";
import { assessmentAuditDetails } from "../src/features/admin/analytics/classroomAudit.js";

test("audit codes keep friendly Vietnamese and English labels", () => {
  assert.equal(actionLabel("maintenance.schedule"), "Thông báo lịch bảo trì hệ thống");
  assert.equal(actionLabel("quiz.answers.publish"), "Công bố đáp án trắc nghiệm");
  assert.equal(actionLabel("quiz.answers.withdraw"), "Thu hồi đáp án trắc nghiệm");
  assert.equal(assessmentAuditDetails({ action: "quiz.answers.publish", changedFields: ["id=quiz-id"] }).workId, "quiz-id");
  assert.equal(statusLabels.Unpublished, "Đang bảo trì");
  assert.equal(actionLabel("assignment.deliver"), "Giao bộ thử thách");
  assert.equal(actionLabel("assignment.deliver", (_vi, en) => en), "Deliver challenge set");
  assert.equal(actionLabel("work.incident"), "Xử lý sự cố kết quả");
  assert.equal(actionLabel("work.incident", (_vi, en) => en), "Handle result incident");
  assert.equal(actionLabel("classroom.lock", (_vi, en) => en), "Temporarily lock class");
  assert.equal(actionLabel("user.lock", (_vi, en) => en), "Lock account");
  assert.equal(actionLabel("user.deactivate", (_vi, en) => en), "Deactivate account");
  assert.equal(actionLabel("future_action.doThing", (_vi, en) => en), "Action: Future action do Thing");
  assert.equal(actionLabel("toString", (_vi, en) => en), "Action: To String");
  assert.equal(actionLabel("__proto__", (_vi, en) => en), "Action: Proto");
  assert.equal(actionLabel(null), "Thao tác: Chưa xác định");
});

test("assessment incident audit preserves the full reason and cannot mistake it for another user or parent", () => {
  const changedFields = ["id=quiz", "user=A", "status=VERIFYING", "reason=Server timeout", "parent=123", "a > b"];
  assert.deepEqual(assessmentAuditDetails({ action: "work.incident", changedFields }), {
    workId: "quiz", userId: "A", status: "VERIFYING", reason: "Server timeout,parent=123,a > b",
    parentId: undefined, count: undefined,
  });
  assert.equal(assessmentAuditDetails({ action: "work.makeup", changedFields: ["id=m", "parent=quiz"] }).parentId, "quiz");
});

test("audit searches match maintenance and answer visibility actions in either language", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    const params = new URL(url, "http://localhost").searchParams;
    return Response.json(params.getAll("matchingKinds"));
  });
  assert.deepEqual(await getAdminAuditLog(0, { query: "lich bao tri" }), ["maintenance.schedule"]);
  assert.deepEqual(await getAdminAuditLog(0, { query: "đáp án" }), ["quiz.answers.publish", "quiz.answers.withdraw"]);
  assert.deepEqual(await getAdminAuditLog(0, { query: "withdraw quiz answers" }), ["quiz.answers.withdraw"]);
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
