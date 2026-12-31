import { mayAssign } from "./assessmentPolicy.js";
import { loadRoster } from "./assessmentService.js";

export function eligibleStudentIds(students, deliveredIds = []) {
  const delivered = new Set(deliveredIds);
  return students.filter(student => !student.unavailable && !student.locked && student.userId && !delivered.has(student.userId))
    .map(student => student.userId);
}

export function selectedStudentIds(eligible, selection) {
  if (selection === null) return eligible;
  const selected = new Set(selection);
  return eligible.filter((id) => selected.has(id));
}

export async function checkCurrentClass(classId, roster, text) {
  const current = await loadRoster(classId);
  const members = current.students;
  const previous = new Set(eligibleStudentIds(roster));
  const eligible = new Set(eligibleStudentIds(members));
  const added = members.filter(row => eligible.has(row.userId) && !previous.has(row.userId));
  const removed = roster.filter(row => previous.has(row.userId) && !eligible.has(row.userId));
  let message = "";
  if (current.lockedAt) message = text("Lớp đang tạm khóa để xử lý sự cố.", "The class is temporarily locked for maintenance.");
  else if (!mayAssign(current)) message = text("Lớp không còn nhận bài mới.", "This class no longer accepts new assessments.");
  else if (added.length || removed.length) {
    const names = rows => rows.map(row => row.name).join(", ");
    message = [text("Danh sách lớp đã đổi. Hãy kiểm tra lại.", "The class roster changed. Review your selection."),
      added.length ? text(`Sinh viên mới đủ điều kiện gồm ${names(added)}.`, `Newly eligible students include ${names(added)}.`) : "",
      removed.length ? text(`${names(removed)} không còn đủ điều kiện.`, `${names(removed)} can no longer receive this assessment.`) : ""].filter(Boolean).join(" ");
  }
  if (message) throw Object.assign(new Error(message), { status: 409 });
}
