import { api, saveBlob } from "../../../api/apiClient.js";
import { getClassroomState } from "../workspace/instructorWorkspaceService.js";

async function fetchStudentResults(classId) {
  const query = classId ? "?" + new URLSearchParams({ classId }) : "";
  try {
    return await api("/instructor/student-results" + query);
  } catch (error) {
    // An older server has no report route. Always fetch a fresh snapshot,
    // then verify the requested class even if the 404 meant it was removed.
    if (error.status !== 404) throw error;
    return getClassroomState();
  }
}

export async function loadStudentResults(classId, format, translate, onSnapshot) {
  const { students, classes } = await fetchStudentResults(classId);
  const classroom = classes.find(item => item.id === classId);
  if (classId && !classroom) throw new Error("Lớp không khả dụng.");
  const rows = classId ? students.filter((row) => row.classId === classId) : students;
  onSnapshot?.({ classId, classroom, count: rows.length, classCount: classId ? 1 : classes.length });
  if (!rows.length) throw new Error("Chưa có dữ liệu để xuất.");
  if (format === "CSV") return exportStudentRows(rows, classes, translate);
  const names = new Map(classes.map(({ id, name }) => [id, name]));
  return JSON.stringify({
    dataSource: "api",
    classId: classId || null,
    students: rows.map((row) => ({ ...row, className: names.get(row.classId) })),
  }, null, 2);
}

export function exportPreview(scope, format, lastExport, emptyReport) {
  const sameExport = !scope.invalid && lastExport?.classId === scope.selected && lastExport.format === format;
  if (!scope.invalid && emptyReport?.classId === scope.selected &&
      (emptyReport.classes === scope.classes || !scope.rows.length))
    return { ...emptyReport, exported: false, previousCount: sameExport ? lastExport.count : null };
  if (sameExport) return { ...lastExport, exported: true };
  return { count: scope.rows.length, classCount: scope.classes.length, classroom: scope.classroom, exported: false };
}

export function csvCell(value) {
  let text = String(value ?? "");
  if (/^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function downloadFile(content, name, type = "text/csv;charset=utf-8;") {
  saveBlob(new Blob([content], { type }), name);
}
export function exportStudentRows(rows, classes, translate = (label) => label) {
  const headers = ["Họ tên", "Email", "Lớp", "Điểm quiz / 100", "Quiz đã nộp", "Bài thực hành đã xong", "Bài thực hành được giao", "Tiến độ (%)", "Mã lớp học"];
  const classNames = new Map(classes.map(({ id, name }) => [id, name]));
  const records = rows.map((row) => [
    row.name,
    row.email,
    classNames.get(row.classId),
    row.score,
    row.quizzesSubmitted,
    row.completedLessons,
    row.assignedLessons,
    row.progressPercent,
    row.classId,
  ]);
  return (
    "\uFEFF" +
    [headers.map((header) => translate(header)), ...records]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")
  );
}
