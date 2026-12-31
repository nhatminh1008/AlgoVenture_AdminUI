import { incidentStatuses } from "../workspace/recoveryPolicy.js";

const reasons = {
  SUBMITTED: ["Nộp chủ động", "Submitted"],
  BLANK_PAPER: ["Nộp trắng", "Submitted blank"],
  NO_CORRECT_ANSWER: ["Không có câu nào đúng đủ", "No fully correct answers"],
  COMPLETED: ["Hoàn thành", "Completed"],
  ABANDONED: ["Xác nhận bỏ lượt", "Ended attempt"],
  NOT_STARTED: ["Quá hạn chưa làm", "Not started by deadline"],
  CLOSED: ["Đã đóng bài", "Assessment closed"],
  DEADLINE: ["Tự nộp khi đến hạn", "Auto-submitted at deadline"],
  TIMEOUT: ["Tự nộp khi hết giờ", "Auto-submitted on timeout"],
  DEVICE_CHANGED: ["Tự nộp do đổi thiết bị", "Auto-submitted after changing device"],
  LEFT_CLASS: ["Tự nộp khi rời lớp", "Auto-submitted on leaving class"],
  CLOSED_WHILE_AWAY: ["Đóng khi đã rời lớp", "Closed while outside class"],
  REMOVED: ["Bị loại khỏi lớp", "Removed from class"],
  REPLACED: ["Lượt đã thay thế", "Attempt replaced"],
  CANCELED: ["Đã hủy", "Canceled"],
  MISSING_SCORE: ["Đã nộp, mất dữ liệu điểm", "Submitted, score lost"],
  VERIFYING: ["Đang xác minh sự cố", "Incident under review"],
  MAKEUP_PENDING: ["Đã bố trí làm bù, chưa có điểm", "Makeup scheduled, score pending"],
  LOST_RESULT: ["Mất kết quả, không khôi phục được", "Result lost and unrecoverable"],
};

export function resultReason(reason, text = vi => vi, missingScore = false) {
  const label = Object.hasOwn(reasons, reason) ? text(...reasons[reason]) : reason;
  if (missingScore && !["MISSING_SCORE", "VERIFYING", "MAKEUP_PENDING", "LOST_RESULT"].includes(reason))
    return [label, text(...reasons.MISSING_SCORE)].filter(Boolean).join(" · ");
  return label || "—";
}

// Share one explanation across the live gradebook, individual reports and quiz history.
export function gradeExplanation(result, canceled, text = vi => vi) {
  if (!result) return "";
  const { reason, quizOutcome, incidentStatus, missingScore } = result;
  if (canceled) return reason && reason !== "CANCELED" ? reason : text(...reasons.CANCELED);
  if (result.verifyingMakeupId)
    return text("Đang xác minh đợt bù", "Makeup under review") + " #" + result.verifyingMakeupId.slice(-8);
  if (reason === "MAKEUP_PENDING") return resultReason(reason, text);
  const parts = [];
  if (reason === "BLANK_PAPER" || reason === "NO_CORRECT_ANSWER") parts.push(text(...reasons.SUBMITTED));
  if (reason !== "VERIFYING" || incidentStatus !== "CONFIRMED") {
    if (reason || missingScore) parts.push(resultReason(reason, text, missingScore));
  }
  if (quizOutcome && quizOutcome !== reason) parts.push(resultReason(quizOutcome, text));
  if (incidentStatus && incidentStatus !== "NONE" && Object.hasOwn(incidentStatuses, incidentStatus)
    && !(incidentStatus === "VERIFYING" && reason === "VERIFYING"))
    parts.push(text(...incidentStatuses[incidentStatus]));
  return parts.join(" · ");
}

export function completionLabel(done, total, locale = "vi-VN") {
  if (!total) return "—";
  const percent = (done / total).toLocaleString(locale, { style: "percent", maximumFractionDigits: 2 });
  return `${done}/${total} · ${percent}`;
}

export function dueSoon(record) {
  const result = record.official ?? record;
  return !record.canceled && result.canPlay !== false && record.canPlay !== false &&
    record.timing === "DUE_SOON" && (!result.completed || Boolean(result.replacement));
}

// Only root work contributes to progress. Makeup scores are already folded into its result on the server.
export function gradeRows(book, work) {
  const selected = work ? new Set(work.recipientUserIds) : null;
  const counted = new Set(book.works.filter(item => !item.parentId && item.status !== "Canceled").map(item => item.id));
  return book.students.filter(row => !work || selected.has(row.userId)).map(row => {
    const relevant = row.results.filter(entry => work ? entry.id === work.id : counted.has(entry.id));
    return { ...row, id: row.userId, result: work ? relevant[0] : null,
      done: relevant.filter(item => item.completed).length, total: work ? 1 : relevant.length };
  });
}

export function stageProgress(work, result) {
  const lessons = Object.entries(work?.stages ?? {});
  let completed = 0;
  let passed = 0;
  let total = 0;
  for (const [id, stages] of lessons) {
    const count = stages.filter(level => result?.passed?.[id]?.includes(level)).length;
    if (stages.length && stages.length === count) completed++;
    passed += count;
    total += stages.length;
  }
  return { completed, lessons: lessons.length, passed, total };
}

// The same stage scope and verified results drive both the gradebook and the lesson list.
// Attempts, including progress-only legacy records, supply history links but cannot award a pass.
export function practiceItems(work, result, items = []) {
  if (!work?.stages || !result) return items;
  const details = new Map(items.map(item => [item.lessonId, item]));
  const canceled = work.status === "Canceled";
  return Object.entries(work.stages).map(([lessonId, levels]) => {
    const detail = details.get(lessonId);
    const stages = levels.map(stage => {
      const passed = Boolean(result.passed?.[lessonId]?.includes(stage));
      const best = result.best?.[lessonId]?.[stage];
      return { stage, passed, score: canceled ? null : best ?? null };
    });
    const complete = stages.length > 0 && stages.every(stage => stage.passed);
    const missing = stages.some(stage => stage.passed && stage.score == null);
    const known = stages.length > 0 && (complete || Number.isFinite(result.score))
      && (!missing || result.incidentStatus === "FINAL_LOSS");
    const score = known ? stages.reduce((sum, s) => sum + (s.score ?? 0), 0) / stages.length : null;
    const hasProgress = detail?.status === "COMPLETED" || detail?.status === "GRADED" || stages.some(stage => stage.passed);
    const incomplete = hasProgress ? "INCOMPLETE" : detail?.status ?? "NOT_STARTED";
    return { ...detail, lessonId, stages, completedAt: complete ? detail?.completedAt : null,
      status: complete ? "COMPLETED" : incomplete, score: canceled ? 0 : score };
  });
}

export function scoreDistribution(rows) {
  const bins = [0, 0, 0, 0, 0];
  let measured = 0;
  let sum = 0;
  for (const { result } of rows) {
    const score = result?.score;
    if (!Number.isFinite(score) || score < 0 || score > 100) continue;
    bins[Math.min(4, Math.floor(score / 20))]++;
    measured++;
    sum += score;
  }
  return { bins, average: measured ? sum / measured : null, measured };
}

export function reportIndex(book, roster = []) {
  const people = new Map(roster.filter(row => !row.classId || !book.classId || row.classId === book.classId)
    .map(row => [row.id, row.userId]));
  const results = new Map(book.students.map(student =>
    [student.userId, new Map(student.results.map(item => [item.id, item]))]));
  const works = new Map(book.works.map(item => [item.id, item]));
  return (student, record) => {
    if (!record) return record;
    // The report can arrive before the class list has seen a new enrollment.
    const userId = student?.userId ?? people.get(student?.enrollmentId ?? student);
    const differentClass = student?.classId && book.classId && student.classId !== book.classId;
    const official = userId && !differentClass && results.get(userId)?.get(record.id);
    const work = works.get(record.id);
    // completed is always present in today's API, even on rows returned before a departure.
    if (!official || !work) return { id: record.id, needsRefresh: true };
    const progress = stageProgress(work, official);
    return {
      ...record, official, work, completed: official.completed, canceled: work?.status === "Canceled",
      officialScore: official.score, reason: official.reason, submittedAt: official.submittedAt,
      ...(progress.total ? { completedItems: progress.completed, assignedItems: progress.lessons,
        passedStages: progress.passed, totalStages: progress.total } : {}),
    };
  };
}
