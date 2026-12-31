import { api } from "../../../api/apiClient.js";
import { loadGradebook } from "../workspace/assessmentService.js";
import { stageProgress } from "./gradeSummary.js";

function sameInstant(a, b) {
  return (a ?? null) === (b ?? null) || (a != null && b != null && Date.parse(a) === Date.parse(b));
}

// Only compare fields that describe the same result. Quiz statistics describe the
// delivery's own receipts, while the official result may come from a makeup.
function sameResult(record, official, work) {
  if (record.canceled != null && record.canceled !== (work.status === "Canceled")) return false;
  if (record.reception && record.reception !== "ARCHIVED" && record.canceled != null &&
      (work.archivedAt || (record.reception === "CLOSED") !== ["Closed", "Canceled"].includes(work.status))) return false;
  if (record.completed != null && record.completed !== official.completed) return false;
  if (record.canPlay != null && official.canPlay != null && record.canPlay !== official.canPlay) return false;
  if ((record.completed != null || Object.hasOwn(record, "officialScore")) &&
      (record.officialScore ?? null) !== (official.score ?? null)) return false;
  if (!sameInstant(record.submittedAt, official.submittedAt) ||
      !sameInstant(record.creditedMakeupDueAt, official.creditedMakeupDueAt)) return false;
  if (Boolean(record.replacement) !== Boolean(official.replacement)) return false;
  for (const key of ["reason", "incidentStatus", "missingScore", "quizOutcome", "creditedMakeupId", "verifyingMakeupId"]) {
    if ((record[key] ?? null) !== (official[key] ?? null)) return false;
  }
  if (record.passedStages != null) {
    const progress = stageProgress(work, official);
    if (record.passedStages !== progress.passed || record.completedItems !== progress.completed ||
        record.totalStages !== progress.total || record.assignedItems !== progress.lessons) return false;
  }
  return true;
}

// Both requests can straddle a change. Retry once and hide an inconsistent pair.
export async function loadProgressWithGrades(classId, load, { workId, query } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const [report, book] = await Promise.all([load(), loadGradebook(classId)]);
    if (book.classId !== classId) continue;
    const works = new Map(book.works.map(work => [work.id, work]));
    const people = new Map(book.students.map(row => [row.userId, new Map(row.results.map(result => [result.id, result]))]));
    if (workId && !query?.trim()) {
      // The page can predate an additional delivery, even when every visible row
      // is still correct. Count only current members with a result for this work.
      let recipients = 0;
      for (const results of people.values()) if (results.has(workId)) recipients++;
      if (!works.has(workId) || report.total !== recipients) continue;
    }
    const rows = report.student ? [report] : report.items;
    let deadlineChanged = false;
    let resultChanged = false;
    const aligned = rows.every(row => {
      const results = people.get(row.student.userId);
      if (!results) return false;
      // Only a full student report covers every delivery. A page of students or
      // the detail of one delivery legitimately omits the rest of the gradebook.
      const full = row === report && Array.isArray(row.assignments) && Array.isArray(row.quizzes);
      const records = full ? [...row.assignments, ...row.quizzes] : [row.assignment ?? row.quiz];
      if (full) {
        const reported = new Set(records.map(record => record.id));
        // Legacy quizzes of unknown applicability can be omitted by the report.
        // Never let one such quiz hide a new assignment or another recipient.
        const omitted = new Set(row.hasUnverifiedQuizHistory ? row.unverifiedQuizIds : []);
        for (const id of results.keys()) {
          if (reported.has(id) || (omitted.has(id) && works.get(id)?.kind === "quiz")) continue;
          resultChanged = true;
          return false;
        }
      }
      return records.every(record => {
        if (workId && record.id !== workId) return false;
        const official = results.get(record.id);
        const work = works.get(record.id);
        if (!official || !work) {
          resultChanged = true;
          return false;
        }
        if (!sameInstant(record.cutoff, official.dueAt) ||
            (record.preciseDeadline != null && record.preciseDeadline !== official.preciseDeadline)) {
          deadlineChanged = true;
          return false;
        }
        if (!sameResult(record, official, work)) {
          resultChanged = true;
          return false;
        }
        return true;
      });
    });
    if (aligned) return { ...report, book };
    if (deadlineChanged && attempt === 1) return { needsRefresh: true, deadlineChanged: true };
    if (resultChanged && attempt === 1) return { needsRefresh: true, resultChanged: true };
  }
  return { needsRefresh: true };
}

export function studentProgressPath(classId, enrollmentId) {
  return `/instructor/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(enrollmentId)}`;
}

export function studentDetailsPath(student, kind, workId, tableSearch, submittedOnly = false) {
  const params = new URLSearchParams({ progressSearch: tableSearch, tab: kind });
  if (workId) params.set(kind === "quizzes" ? "quizId" : "assignmentId", workId);
  else if (kind === "quizzes" && submittedOnly) params.set("filter", "submitted");
  return `${studentProgressPath(student.classId, student.id)}?${params}`;
}

export function studentAssignmentPath(classId, enrollmentId, assignmentId) {
  return `${studentProgressPath(classId, enrollmentId)}/assignments/${encodeURIComponent(assignmentId)}`;
}

export function practiceHistoryPath(assignmentPath, lessonId) {
  return `${assignmentPath}/lessons/${encodeURIComponent(lessonId)}/attempts`;
}

export function getPracticeHistory(path, page) {
  return api(`${path}?${new URLSearchParams({ page })}`);
}

export function getStudentProgress(path, quizId) {
  return api(`${path}/progress${quizId ? `?${new URLSearchParams({ quizId })}` : ""}`);
}

export function getStudentAssignment(path) {
  return api(path);
}

export function getAssignmentResults(classId, assignmentId, page, q) {
  return getWorkResults(classId, "assignments", assignmentId, page, q);
}

export function getPracticeStatistics(classId, assignmentId) {
  return api(`/instructor/classes/${encodeURIComponent(classId)}/assignments/${encodeURIComponent(assignmentId)}/results/statistics`);
}

export function getQuizResults(classId, quizId, page, q) {
  return getWorkResults(classId, "quizzes", quizId, page, q);
}

function getWorkResults(classId, kind, id, page, q) {
  const params = new URLSearchParams({ page });
  if (q) params.set("q", q);
  return api(`/instructor/classes/${encodeURIComponent(classId)}/${kind}/${encodeURIComponent(id)}/results?${params}`);
}

export function getQuizQuestionResults(classId, quizId) {
  return api(`/instructor/classes/${encodeURIComponent(classId)}/quizzes/${encodeURIComponent(quizId)}/results/questions`);
}

export async function getStudentQuiz(path, page, attemptId) {
  // The receipt is historical. Read the live status after it so a cancellation
  // during review applies to the header, table and answers in the same render.
  let review, reviewError;
  if (attemptId) {
    try {
      review = await api(`${path}/attempts/${encodeURIComponent(attemptId)}`);
    } catch (failure) {
      reviewError = failure.message;
    }
  }
  const history = await api(`${path}?page=${page}`);
  return { ...history, review, reviewError };
}
