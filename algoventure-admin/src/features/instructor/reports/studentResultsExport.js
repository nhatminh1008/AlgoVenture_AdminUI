import { api } from "../../../api/apiClient.js";

// The server owns the unique class export. A retry must never fall back to a fresh roster.
export async function finalGradeFile(classId, create = false) {
  if (!classId?.trim()) throw new Error("Hãy chọn lớp học.");
  const path = `/instructor/classes/${encodeURIComponent(classId)}/export`;
  if (create) await api(path, { method: "POST", body: {}, download: true });
  const file = await api(path, { download: true, cache: "no-store" });
  if (!file?.size) throw new Error("Không tải được tệp bảng điểm.");
  return file;
}
