import { api } from "../../../api/apiClient.js";

function key(id) {
  if (typeof id !== "string" || !id.trim()) throw new Error("Thiếu mã định danh.");
  return encodeURIComponent(id);
}

const room = id => `/instructor/classes/${key(id)}`;
const assignment = id => `/instructor/assignments/${key(id)}`;
const post = (path, body = {}) => api(path, { method: "POST", body });

export const loadGradebook = classId => api(room(classId) + "/gradebook");
export async function loadRoster(classId) {
  const data = await api(room(classId) + "/roster");
  if (data?.classId !== classId || !Array.isArray(data.students) || !Array.isArray(data.departures))
    throw new Error("Không tải được danh sách lớp.");
  return data;
}

// Other pages (class directory and reports) use the instructor workspace. Invalidate
// it only when an enrolment or a class permission actually changed.
export function rosterChanged({ classroom, students }, snapshot) {
  if (!classroom || !snapshot || snapshot.classId !== classroom.id) return false;
  if (["lockedAt", "archivedAt", "exportedAt"].some(field => Boolean(classroom[field]) !== Boolean(snapshot[field]))) return true;
  if (students.length !== snapshot.students.length) return true;
  const byId = new Map(students.map(row => [row.id, row]));
  return snapshot.students.some(row => {
    const previous = byId.get(row.id);
    return !previous || previous.userId !== row.userId || Boolean(previous.unavailable) !== Boolean(row.unavailable);
  });
}

export const listDepartures = classId => api(room(classId) + "/departures");
export const setClassArchived = (classId, archive) => archive
  ? api(room(classId), { method: "DELETE" })
  : post(room(classId) + "/restore");

export function updateMembership(classId, userId, remove, reason = "") {
  const path = room(classId) + "/members/" + key(userId);
  if (!remove) return post(path + "/allow-return");
  if (!reason.trim()) throw new Error("Cần nêu lý do loại sinh viên.");
  return post(path + "/remove", { reason: reason.trim() });
}

export function performWorkAction(work, action, payload = {}) {
  if (action === "publish" || action === "withdraw") {
    return api(`/instructor/quizzes/${key(work.id)}/answers`, { method: "PUT", body: { published: action === "publish" } });
  }
  if (action === "archive") {
    return api(work.kind === "quiz" ? `/instructor/quizzes/${key(work.id)}` : assignment(work.id), { method: "DELETE" });
  }
  if (!["restore", "close", "cancel", "extend", "recipients", "replacement", "makeup", "incident"].includes(action))
    throw new Error("Thao tác không hợp lệ.");
  return post(assignment(work.id) + "/" + action, payload);
}

export async function listNotices() {
  const notices = await api("/instructor/notices", {
    cache: "no-store", signal: globalThis.AbortSignal?.timeout?.(90_000),
  });
  // A former learner's personal results never belong to the instructor inbox.
  return (notices ?? []).filter(item => item.kind === "MAINTENANCE");
}
export const readNotice = id => post(`/instructor/notices/${key(id)}/read`);
