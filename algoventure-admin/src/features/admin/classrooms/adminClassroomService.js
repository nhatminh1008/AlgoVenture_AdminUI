import { api } from "../../../api/apiClient.js";

const ADMIN_CLASSROOMS_PATH = "/admin/classes";

function getClassroomPath(id) {
  return `${ADMIN_CLASSROOMS_PATH}/${encodeURIComponent(id)}`;
}

export function listClassrooms(page = 0) {
  return api(ADMIN_CLASSROOMS_PATH + "?page=" + page + "&size=10");
}

export function setClassroomLocked(id, locked) {
  return api(getClassroomPath(id) + "/lock", { method: "PUT", body: { locked } });
}

export function listClassroomMembers(classroomId) {
  return api(getClassroomPath(classroomId) + "/members");
}

export function listClassroomChallengeSets(classroomId) {
  return api(getClassroomPath(classroomId) + "/challenge-sets");
}
