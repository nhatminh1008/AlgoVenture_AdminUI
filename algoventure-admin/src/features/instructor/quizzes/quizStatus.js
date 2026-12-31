const QUIZ_STATUS_LABELS = {
  Draft: "Bản nháp",
  Published: "Đang giao",
  Canceled: "Đã hủy",
  Closed: "Đã đóng",
};

export function getQuizStatusLabel(quiz) {
  return quiz.archivedAt && quiz.status !== "Canceled" ? "Đã lưu trữ" : QUIZ_STATUS_LABELS[quiz.status] ?? quiz.status;
}

export function canEditQuiz(quiz, classroomArchivedAt) {
  return !classroomArchivedAt && !quiz.archivedAt && quiz.status === "Draft";
}

export function canAddQuizRecipients(quiz, classroomArchivedAt) {
  return !classroomArchivedAt && !quiz.archivedAt && !quiz.parentId &&
    quiz.status === "Published" && quiz.recipientCount != null;
}
