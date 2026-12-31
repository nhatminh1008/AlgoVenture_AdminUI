import { studentResult } from "./assessmentPolicy.js";

export const incidentStatuses = {
  NONE: ["Chưa có sự cố", "No incident"],
  VERIFYING: ["Đang xác minh", "Under review"],
  CONFIRMED: ["Đã xác nhận lỗi hệ thống, chưa khôi phục được", "Confirmed system issue, recovery failed"],
  RESOLVED: ["Đã xử lý", "Resolved"],
  FINAL_LOSS: ["Mất kết quả cuối kỳ", "Final loss"],
};

export function canSetIncident(work, result, next) {
  if (!result || result.verifyingMakeupId || !["Active", "Published", "Closed"].includes(work.status)) return false;
  const current = result.incidentStatus ?? "NONE";
  switch (next) {
    case "VERIFYING": return current === "NONE" || current === "RESOLVED";
    case "CONFIRMED": return current === "VERIFYING";
    case "RESOLVED": return !result.missingScore && pendingIncident(result);
    case "FINAL_LOSS": return current === "CONFIRMED" && work.status === "Closed" && (result.missingScore || !result.completed);
    default: return false;
  }
}

export function pendingIncident(result) {
  return !result?.verifyingMakeupId && ["VERIFYING", "CONFIRMED"].includes(result?.incidentStatus);
}

export function incidentIssues(book, text = vi => vi) {
  const works = new Map(book.works.filter(item => item.status !== "Canceled").map(item => [item.id, item]));
  const issues = [];
  for (const student of book.students ?? []) {
    for (const row of student.results ?? []) {
      const work = works.get(row.id);
      if (!work || !pendingIncident(row)) continue;
      const title = `${work.title} · #${work.id.slice(-8)}`;
      const receipt = work.kind === "quiz" && row.missingScore && row.completed
        ? text(" · Cần kết luận về biên nhận cũ", " · Review the earlier receipt") : "";
      const action = `${student.name} · ${text(...incidentStatuses[row.incidentStatus])}${receipt}`;
      issues.push({ id: work.id, title, action, student: student.name });
    }
  }
  return issues;
}

// dueAt is already an exclusive cutoff. A personal extension supersedes the class deadline.
export function requiredDeadlineAt(action, work, students) {
  if (action !== "recipients" && action !== "replacement") return Infinity;
  const cutoff = item => Date.parse(item?.dueAt ?? work.dueAt) || 0;
  if (!students.length || action === "recipients") return cutoff(work);
  return students.reduce((earliest, row) => Math.min(earliest, cutoff(studentResult(row, work))), Infinity);
}

function stageKey(stages = {}) {
  return JSON.stringify(Object.keys(stages).sort().map(id => [id, [...stages[id]].sort((a, b) => a - b)]));
}

// Each grant has one scope. Students from different incidents must be selected separately.
export function recoveryGroups(work, students) {
  const groups = new Map();
  for (const row of students) {
    const stages = studentResult(row, work)?.incidentStages;
    if (!stages || !Object.keys(stages).length) continue;
    const key = stageKey(stages);
    if (!groups.has(key)) groups.set(key, { key, stages, students: [] });
    groups.get(key).students.push(row);
  }
  return [...groups.values()];
}

export function missingPrerequisite(work, works, students, stages) {
  const origin = works.find(item => item.id === work.parentId) ?? work;
  for (const row of students) {
    const root = studentResult(row, origin);
    const current = studentResult(row, work);
    for (const [lesson, levels] of Object.entries(stages)) {
      const passed = new Set([...(root?.passed?.[lesson] ?? []), ...(current?.passed?.[lesson] ?? [])]);
      let required;
      for (const stage of origin.stages?.[lesson] ?? []) {
        if (levels.includes(stage)) {
          if (required != null) return { name: row.name, lesson, stage: required };
        } else if (!passed.has(stage)) required ??= stage;
      }
    }
  }
  return null;
}

function playableMakeups(work, works, students) {
  // The class deadline alone cannot account for personal extensions.
  const playable = new Set();
  for (const student of students) {
    for (const result of student.results) if (result.canPlay !== false) playable.add(result.id);
  }
  const parent = work.parentId ?? work.id;
  return works.filter(item => item.id !== work.id && item.parentId === parent && playable.has(item.id) &&
    item.kind === "quiz" && !item.archivedAt && ["Active", "Published"].includes(item.status));
}

export function affectedWorks(work, works, action) {
  if (action !== "cancel" || work.parentId) return [work];
  return [work, ...works.filter(item => item.parentId === work.id && item.status !== "Canceled")];
}

// Check only fields relevant to the action. Unrelated grades changing must not interrupt the form.
export function actionSnapshot(work, works, students, action, selected) {
  const touched = action === "publish" ? [work, ...playableMakeups(work, works, students)] : affectedWorks(work, works, action);
  const recipients = action === "makeup"
    ? works.filter(child => child.parentId === work.id && ["Published", "Active"].includes(child.status))
      .flatMap(child => child.recipientUserIds).sort()
    : [];
  const scope = touched.map(item => [item.id, item.status, item.archivedAt, item.dueAt,
    [...(item.recipientUserIds ?? [])].sort(),
    ...(action === "makeup" && item.kind === "quiz" ? [item.answersPublished, item.answersEverPublished] : []),
    ...(["cancel", "close"].includes(action) ? [item.runningAttemptCount, item.canClose] : [])]);
  const ids = new Set(selected);
  const people = students.filter(row => ids.has(row.userId)).map(row => {
    const result = studentResult(row, work);
    if (action === "extend" || action === "recipients") return [row.userId, result?.dueAt];
    return [row.userId, result?.dueAt, result?.incidentStatus, stageKey(result?.incidentStages ?? {}),
      result?.replacement, stageKey(result?.replacementStages ?? {}), result?.verifyingMakeupId,
      result?.missingScore, result?.completed, stageKey(result?.passed ?? {})];
  });
  return JSON.stringify([scope.sort(), recipients, people.sort()]);
}

// Publication restricts linked makeups only. Ignore IDs and order when comparing student-visible content.
export function sameQuizContent(source, candidate) {
  if (!source?.questions?.length || source.questions.length !== candidate?.questions?.length) return false;
  const normalize = value => (value ?? "").normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
  const key = quiz => JSON.stringify(quiz.questions.map(question => JSON.stringify([
    normalize(question.prompt), (question.options ?? []).map(option => normalize(option.text)).sort(),
  ])).sort());
  return key(source) === key(candidate);
}

// Questions live in the instructor workspace. A newer gradebook may already
// contain a linked delivery the workspace has not yet seen.
export function publicationRisks(work, works, students, source, quizzes) {
  const records = new Map(quizzes.map(quiz => [quiz.id, quiz]));
  return playableMakeups(work, works, students).flatMap(item => {
    const quiz = records.get(item.id);
    const known = Boolean(source?.questions?.length && quiz?.questions?.length);
    return known && !sameQuizContent(source, quiz) ? [] : [{ id: item.id, title: item.title, known }];
  });
}
