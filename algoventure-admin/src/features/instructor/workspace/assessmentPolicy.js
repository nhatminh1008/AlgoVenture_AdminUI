import { classroomDeadlineStatus, workSettings } from "./classroomWorkPolicy.js";

export function mayManageClass(room) {
  return Boolean(room && !room.archivedAt && !room.lockedAt);
}

export function mayAssign(room) {
  return mayManageClass(room) && !room.exportedAt;
}

// The gradebook is polled independently of the workspace and includes archived quizzes.
export function answerAction(work, quiz) {
  if (work.kind !== "quiz" || work.status !== "Closed") return null;
  const visible = work.answersPublished ?? quiz?.answersPublished;
  if (typeof visible !== "boolean") return null;
  return visible ? "withdraw" : "publish";
}

export function withAnswerVisibility(items, saved) {
  return items.map(item => item.id === saved.id ? {
    ...item,
    answersPublished: saved.answersPublished,
    answersEverPublished: Boolean(item.answersEverPublished || item.answersPublished ||
      saved.answersEverPublished || saved.answersPublished),
  } : item);
}

export function workActions(room, work, quiz) {
  if (!room || room.lockedAt || work.status === "Canceled") return [];
  const release = answerAction(work, quiz);
  if (room.archivedAt || work.archivedAt) {
    const actions = release ? [release] : [];
    if (!room.archivedAt && work.status === "Closed") actions.push("restore");
    return actions;
  }
  const actions = [];
  if (mayAssign(room) && ["Active", "Published", "Closed"].includes(work.status)) actions.push("incident");
  if (work.status === "Closed") {
    if (!work.parentId && mayAssign(room)) actions.push("makeup");
    if (release) actions.push(release);
    actions.push("archive", "cancel");
  } else if ((work.status === "Active" || work.status === "Published") && mayAssign(room)) {
    if (!work.parentId) actions.push("recipients");
    actions.push("extend", "replacement");
    if (work.canClose) actions.push("close");
    actions.push("cancel");
  }
  return actions;
}

export const needsReason = action => ["close", "cancel", "replacement", "makeup", "incident"].includes(action);
export const needsStudents = action => ["recipients", "extend", "replacement", "makeup", "incident"].includes(action);
export const isRecovery = action => action === "replacement" || action === "makeup";

export const studentResult = (row, work) => row.results?.find(result => result.id === work.id);

export function overlapsReplacement(work, result) {
  if (!result?.replacement) return false;
  // Older gradebooks kept the grant flag after an unused replacement expired.
  if (result.canPlay === false && Date.parse(result.dueAt ?? work.dueAt) <= Date.now()) return false;
  if (work.kind !== "practice") return true;
  const active = result.replacementStages ?? {};
  const requested = Object.entries(result.incidentStages ?? {});
  // A legacy grant without a stage list cannot safely be treated as disjoint.
  if (!Object.values(active).some(levels => levels.length) || !requested.some(([, levels]) => levels.length)) return true;
  return requested.some(([lesson, levels]) => levels.some(stage => active[lesson]?.includes(stage)));
}

export function actionStudents(students, work, action, works = []) {
  if (work.parentId && ["recipients", "makeup"].includes(action)) return [];
  const assigned = new Set(work.recipientUserIds ?? []);
  const alreadyAssigned = new Set(action === "makeup" ? works
    .filter(child => child.parentId === work.id && ["Published", "Active"].includes(child.status))
    .flatMap(child => child.recipientUserIds) : []);
  return students.filter(row => {
    if (!row.userId || alreadyAssigned.has(row.userId)) return false;
    if (action === "recipients") return !assigned.has(row.userId);
    if (!assigned.has(row.userId)) return false;
    if (!isRecovery(action)) return true;
    const result = studentResult(row, work);
    if (result?.incidentStatus !== "CONFIRMED" || result.verifyingMakeupId) return false;
    return action === "replacement" ? !overlapsReplacement(work, result) : !result.replacement;
  });
}

export function workPayload({ action, reason, selected, wholeClass, settings, stages, quizTemplateId, status, requiredAt }) {
  const payload = {};
  if (needsReason(action)) {
    if (!reason?.trim()) throw new Error("Vui lòng nhập lý do.");
    payload.reason = reason.trim();
  }
  if (needsStudents(action)) {
    if (action !== "extend" || !wholeClass) {
      if (!selected?.length) throw new Error("Hãy chọn sinh viên.");
      payload.recipientUserIds = [...new Set(selected)].sort();
    }
    if (action === "incident") {
      if (!["VERIFYING", "CONFIRMED", "RESOLVED", "FINAL_LOSS"].includes(status))
        throw new Error("Hãy chọn trạng thái xử lý sự cố.");
      payload.status = status;
    } else {
      const now = Date.now();
      const required = action === "extend" || action === "makeup" || now >= requiredAt;
      if (classroomDeadlineStatus(settings, now, { required }).field)
        throw new Error("Hãy chọn hạn nộp trong tương lai.");
      if (settings.due) Object.assign(payload, { due: settings.due, ...workSettings(settings) });
    }
    if ((isRecovery(action) || (action === "incident" && status === "CONFIRMED")) && stages) {
      const chosen = Object.entries(stages).filter(([, list]) => list.length);
      if (!chosen.length) throw new Error("Hãy chọn chặng bị ảnh hưởng.");
      payload.stages = Object.fromEntries(chosen.map(([id, list]) => [id, [...new Set(list)].sort((a, b) => a - b)]));
    }
    if (action === "makeup" && quizTemplateId) payload.quizTemplateId = quizTemplateId;
  }
  return payload;
}

export function workPath(classId, workId, action) {
  const params = new URLSearchParams({ tab: "gradebook" });
  if (workId) params.set("workId", workId);
  if (action) params.set("action", action);
  return `/instructor/classes/${encodeURIComponent(classId)}?${params}`;
}

export function scoreLabel(score, locale = "vi-VN") {
  return Number.isFinite(score) ? score.toLocaleString(locale, { maximumFractionDigits: 2 }) : "—";
}
