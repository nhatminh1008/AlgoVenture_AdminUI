import test from "node:test";
import assert from "node:assert/strict";
import { classroomAuditDetails } from "../src/features/admin/analytics/classroomAudit.js";
import { archiveChecklist } from "../src/features/instructor/classrooms/archiveChecklist.js";
import { loadRoster, rosterChanged } from "../src/features/instructor/workspace/assessmentService.js";
import { eligibleStudentIds, selectedStudentIds } from "../src/features/instructor/workspace/studentRecipients.js";

test("removal notes are a single literal value including delimiters, line breaks and long text", () => {
  const note = "Số lần = 3, bị loại,id=123, true > false\n" + "Lý do ".repeat(150);
  const event = { action: "classroom.remove", changedFields: ["class=abc", "reason=" + note] };
  const expected = { classId: "abc", reason: note };
  assert.deepEqual(classroomAuditDetails(event), expected);
  assert.deepEqual(classroomAuditDetails({ ...event, changedFields: event.changedFields.join(",").split(",") }), expected);
  assert.deepEqual(classroomAuditDetails({ action: "classroom.allow_return", changedFields: ["class=abc"] }),
    { classId: "abc", reason: undefined });
  assert.equal(classroomAuditDetails({ action: "user.role_change" }), null);
});

test("archive lists each open activity once, retains makeup and independent blockers and is independent of export", () => {
  const works = [
    { id: "quiz0001", kind: "quiz", title: "A", status: "Active", blocker: "Còn sinh viên được làm bài." },
    { id: "makeup-22222222", parentId: "quiz0001", kind: "quiz", title: "A", status: "Active" },
    { id: "old", title: "X", status: "Closed" },
    { id: "canceled", title: "Y", status: "Canceled" },
  ];
  const archiveBlockers = ["Đợt giao “A” (#quiz0001) · Còn sinh viên được làm bài.",
    "Đợt bù “A” (#22222222) · Cần đóng hoặc hủy đợt.", "Đang tạm khóa."];
  assert.deepEqual(archiveChecklist({ works, archiveBlockers }), [
    { id: "quiz0001", title: "Quiz · A · #quiz0001", action: "Còn sinh viên được làm bài." },
    { id: "makeup-22222222", title: "Đợt bù · A · #22222222", action: "Cần đóng hoặc hủy đợt." },
    { action: "Đang tạm khóa." },
  ]);
  assert.deepEqual(archiveChecklist({ works: works.slice(2), exportedAt: "2030-09-12", canExport: false }), []);
});

test("roster belongs to the requested class and carries active and former members together", async t => {
  const response = { classId: "a", students: [{ id: "e1", userId: "u1" }], departures: [{ userId: "u2" }] };
  t.mock.method(globalThis, "fetch", async path => {
    assert.equal(path, "/api/instructor/classes/a/roster");
    return Response.json(response);
  });
  assert.deepEqual(await loadRoster("a"), response);
  response.classId = "b";
  await assert.rejects(loadRoster("a"), /danh sách lớp/);
  response.classId = "a";
  delete response.departures;
  await assert.rejects(loadRoster("a"), /danh sách lớp/);
});

test("a different enrolment with the same headcount refreshes the directory without treating sort order as a change", () => {
  const students = [{ id: "e1", userId: "a" }, { id: "e2", userId: "b" }];
  const original = { classroom: { id: "c" }, students };
  const current = { classId: "c", students: [...students].reverse() };
  assert.equal(rosterChanged(original, current), false);
  assert.equal(rosterChanged(original, { ...current, lockedAt: "2027-05-01" }), true);
  assert.equal(rosterChanged(original, { ...current, students: [students[0], { id: "e3", userId: "b" }] }), true);
  assert.equal(rosterChanged(original, { ...current, students: [students[0], { ...students[1], unavailable: true }] }), true);
  assert.equal(rosterChanged(original, { ...current, students: [] }), true);
});

test("a changing class preserves the difference between all and an explicit list of 30 students", () => {
  const before = Array.from({ length: 30 }, (_, i) => ({ userId: String(i) }));
  const chosen = eligibleStudentIds(before);
  const refreshed = eligibleStudentIds([...before, { userId: "new" }]);
  assert.deepEqual(selectedStudentIds(refreshed, null), [...chosen, "new"]);
  assert.deepEqual(selectedStudentIds(refreshed, chosen), chosen);
});
