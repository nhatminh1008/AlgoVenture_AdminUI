import { api } from "../../../api/apiClient.js";

export function getClassroomState() {
  return api("/instructor/state");
}

export async function getInstructorState() {
  const [state, topics, assignmentTemplates] = await Promise.all([
    getClassroomState(),
    api("/instructor/curriculum"),
    api("/instructor/assignment-templates"),
  ]);
  return { ...state, topics, assignmentTemplates };
}

export function saveAssignmentTemplate(values, id) {
  return api(`/instructor/assignment-templates${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST",
    body: values,
  });
}

export function duplicateAssignmentTemplate(assignmentTemplateId) {
  return api(`/instructor/assignment-templates/${encodeURIComponent(assignmentTemplateId)}/duplicate`, { method: "POST" });
}

export function deleteAssignmentTemplate(id) {
  return api(`/instructor/assignment-templates/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function removeAssignment(id) {
  return api(`/instructor/assignments/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function removeQuiz(id) {
  return api(`/instructor/quizzes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function deliverAssignment(classroomId, values) {
  return api(`/instructor/classes/${encodeURIComponent(classroomId)}/assignment-deliveries`, { method: "POST", body: values });
}

export function saveClassroom(values, id) {
  return api(id ? "/instructor/classes/" + encodeURIComponent(id) : "/instructor/classes", {
    method: id ? "PUT" : "POST",
    body: values,
  });
}

export function getClassroomJoinCode(classId) {
  return api(`/instructor/classes/${encodeURIComponent(classId)}/join-code`);
}

export function issueClassroomJoinCode(classId) {
  return api(`/instructor/classes/${encodeURIComponent(classId)}/join-code`, { method: "POST" });
}
