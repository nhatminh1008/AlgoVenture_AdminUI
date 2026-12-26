import { api } from "../../../api/apiClient.js";

export function studentProgressPath(classId, enrollmentId) {
  return `/instructor/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(enrollmentId)}`;
}

export function studentAssignmentPath(classId, enrollmentId, assignmentId) {
  return `${studentProgressPath(classId, enrollmentId)}/assignments/${encodeURIComponent(assignmentId)}`;
}

export function practiceHistoryPath(assignmentPath, lessonId) {
  return `${assignmentPath}/lessons/${encodeURIComponent(lessonId)}/attempts`;
}

export function getPracticeHistory(path, page, signal) {
  return api(`${path}?${new URLSearchParams({ page })}`, { signal });
}

export function getStudentProgress(path, quizId, signal) {
  return api(`${path}/progress${quizId ? `?${new URLSearchParams({ quizId })}` : ""}`, { signal });
}

export function getStudentAssignment(path, signal) {
  return api(path, { signal });
}

export function getAssignmentResults(classId, assignmentId, page, q, signal) {
  return getWorkResults(classId, "assignments", assignmentId, page, q, signal);
}

export function getQuizResults(classId, quizId, page, q, signal) {
  return getWorkResults(classId, "quizzes", quizId, page, q, signal);
}

// The search box updates the URL immediately. A later keypress aborts this
// delay or the outgoing request, leaving page navigation responsive.
function waitForSearch(signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, 300);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

async function getWorkResults(classId, kind, id, page, q, signal) {
  if (q && page === 0 && signal) await waitForSearch(signal);
  const params = new URLSearchParams({ page });
  if (q) params.set("q", q);
  return api(`/instructor/classes/${encodeURIComponent(classId)}/${kind}/${encodeURIComponent(id)}/results?${params}`, { signal });
}

export function getQuizQuestionResults(classId, quizId) {
  return api(`/instructor/classes/${encodeURIComponent(classId)}/quizzes/${encodeURIComponent(quizId)}/results/questions`);
}

export function getStudentQuiz(path, page, signal) {
  return api(`${path}?page=${page}`, { signal });
}

export function getQuizAttempt(path, attemptId, signal) {
  return api(`${path}/attempts/${encodeURIComponent(attemptId)}`, { signal });
}
