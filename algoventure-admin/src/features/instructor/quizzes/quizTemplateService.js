import { api } from "../../../api/apiClient.js";

import { quizQuestionPayload } from "./quizValidation.js";

const library = "/instructor/quiz-templates";

export function getQuizTemplates() {
  return api(library);
}

export function saveQuizTemplate(values, id) {
  const { title, description, questions } = values;
  return api(id ? `${library}/${encodeURIComponent(id)}` : library, {
    method: id ? "PUT" : "POST",
    body: { title, description, questions: questions.map(quizQuestionPayload) },
  });
}

export function duplicateQuizTemplate(id) {
  return api(`${library}/${encodeURIComponent(id)}/duplicate`, { method: "POST" });
}

export function archiveQuizTemplate(id) {
  return api(`${library}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function copyQuizToLibrary(classId, quizId) {
  return api(`/instructor/classes/${encodeURIComponent(classId)}/quizzes/${encodeURIComponent(quizId)}/copy-to-library`,
    { method: "POST" });
}

export function deliverQuizTemplate(classId, values) {
  return api(`/instructor/classes/${encodeURIComponent(classId)}/quiz-deliveries`, { method: "POST", body: values });
}

export function quizTemplatePath(id, action, classId) {
  const path = `/instructor/quizzes/${id ? `${encodeURIComponent(id)}/${action}` : "new"}`;
  return classId ? `${path}?${new URLSearchParams({ classId })}` : path;
}
