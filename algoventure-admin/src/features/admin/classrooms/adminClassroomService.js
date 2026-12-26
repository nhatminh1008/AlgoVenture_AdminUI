import { api } from "../../../api/apiClient.js";
import { listUsers } from "../users/userService.js";

const ADMIN_CLASSROOMS_PATH = "/admin/classes";
const PAGE_SIZE = 10;

function getClassroomPath(id) {
  return `${ADMIN_CLASSROOMS_PATH}/${encodeURIComponent(id)}`;
}

export async function listClassrooms(page = 0, signal) {
  const data = await api(`${ADMIN_CLASSROOMS_PATH}?page=${page}&size=${PAGE_SIZE}`, { signal });
  if (!Array.isArray(data)) return data;

  // Servers predating pagination return a flat list without instructor names.
  const start = page * PAGE_SIZE;
  const rows = data.slice(start, start + PAGE_SIZE);
  const users = rows.length ? await listUsers(signal) : [];
  const names = new Map(users.map(({ id, name }) => [id, name]));
  return {
    items: rows.map((row) => ({ ...row, instructorName: names.get(row.instructorId) })),
    page, pages: Math.ceil(data.length / PAGE_SIZE), total: data.length,
  };
}

export function setClassroomLocked(id, locked) {
  return api(getClassroomPath(id) + "/lock", { method: "PUT", body: { locked } });
}

export function listClassroomMembers(classroomId, signal) {
  return api(getClassroomPath(classroomId) + "/members", { signal });
}

export function listClassroomChallengeSets(classroomId, signal) {
  return api(getClassroomPath(classroomId) + "/challenge-sets", { signal });
}
