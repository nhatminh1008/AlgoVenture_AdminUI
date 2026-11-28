export function pendingDelivery(storage, instructorId, classroomId, values, createId = () => crypto.randomUUID()) {
  const kind = values.quizTemplateId ? "pending-quiz-delivery" : "pending-delivery";
  const key = `algoventure.${kind}:` + JSON.stringify([
    instructorId, classroomId, values.quizTemplateId ?? values.assignmentTemplateId, values.due, [...values.recipientUserIds].sort(),
    values.dueTime ?? null,
  ]);
  const id = storage.getItem(key) ?? createId();
  // Persist before sending so a lost response or a reload can safely replay the same request.
  storage.setItem(key, id);
  return {
    id,
    acknowledge() {
      if (storage.getItem(key) === id) storage.removeItem(key);
    },
  };
}
