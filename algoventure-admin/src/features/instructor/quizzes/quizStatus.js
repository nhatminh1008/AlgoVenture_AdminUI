const QUIZ_STATUS_LABELS = {
  Draft: "Bản nháp",
  Published: "Đã công bố",
  Closed: "Đã đóng",
};

export function getQuizStatusLabel(quiz) {
  return quiz.archivedAt ? "Đã lưu trữ" : QUIZ_STATUS_LABELS[quiz.status] ?? quiz.status;
}

export function canEditQuiz(quiz, classroomArchivedAt) {
  return !classroomArchivedAt && !quiz.archivedAt && quiz.status === "Draft";
}


export function canAddQuizRecipients(quiz, classroomArchivedAt, now = Date.now()) {
  if (classroomArchivedAt || quiz.archivedAt || quiz.status !== "Published" || quiz.recipientCount == null)
    return false;
  if (!quiz.due) return true;
  const cutoff = quiz.dueTime
    ? Date.parse(`${quiz.due}T${quiz.dueTime}+07:00`)
    : Date.parse(`${quiz.due}T00:00:00+07:00`) + 86_400_000;
  return now < cutoff;
}
