import { saveBlob } from "../../../api/apiClient.js";

export function csvCell(value) {
  let text = String(value ?? "");
  if (/^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function downloadFile(content, name, type = "text/csv;charset=utf-8;") {
  saveBlob(new Blob([content], { type }), name);
}
export function exportStudentRows(rows, classes, translate = (label) => label) {
  const headers = ["Họ tên", "Email", "Lớp", "Điểm quiz / 100", "Quiz đã nộp", "Bài thực hành đã xong", "Bài thực hành được giao", "Tiến độ (%)"];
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
  ]);
  return (
    "\uFEFF" +
    [headers.map((header) => translate(header)), ...records]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")
  );
}
