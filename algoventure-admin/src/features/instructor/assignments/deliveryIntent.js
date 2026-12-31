export function pendingDelivery(storage, instructorId, classroomId, values, createId = () => crypto.randomUUID()) {
  const kind = values.quizTemplateId ? "pending-quiz-delivery" : "pending-delivery";
  const key = `algoventure.${kind}:` + JSON.stringify([
    instructorId, classroomId, values.quizTemplateId ?? values.assignmentTemplateId, values.due, [...values.recipientUserIds].sort(),
    values.dueTime ?? null,
    ...(values.quizTemplateId && values.durationMinutes ? [values.durationMinutes] : []),
  ]);
  const id = storage.getItem(key) ?? createId();
  // Persist before sending so a lost response or a reload can safely replay the same request.
  storage.setItem(key, id);
  return intentFor(storage, key, id);
}

function intentFor(storage, key, id) {
  return {
    id,
    acknowledge() {
      if (storage.getItem(key) === id) storage.removeItem(key);
    },
  };
}

// The original key already contains the complete payload. Recover it before
// applying today's roster or deadline defaults, including keys from older tabs.
export function unresolvedQuizDelivery(storage, instructorId, classroomId, templateId) {
  return recover(storage, instructorId, classroomId, templateId, true);
}

export function unresolvedChallengeDelivery(storage, instructorId, classroomId, templateId) {
  return recover(storage, instructorId, classroomId, templateId, false);
}

function recover(storage, instructorId, classroomId, templateId, quiz) {
  const prefix = quiz ? "algoventure.pending-quiz-delivery:" : "algoventure.pending-delivery:";
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(prefix)) continue;
    let fields;
    try {
      fields = JSON.parse(key.slice(prefix.length));
    } catch {
      continue;
    }
    if (!Array.isArray(fields)) continue;
    const [owner, room, savedTemplate, due, recipientUserIds, dueTime, durationMinutes] = fields;
    if (owner !== instructorId || room !== classroomId || savedTemplate !== templateId) continue;
    const id = storage.getItem(key);
    if (id && Array.isArray(recipientUserIds) && recipientUserIds.length) {
      const values = { [quiz ? "quizTemplateId" : "assignmentTemplateId"]: savedTemplate, due, recipientUserIds, dueTime };
      if (quiz && durationMinutes) values.durationMinutes = durationMinutes;
      return { ...intentFor(storage, key, id), values };
    }
  }
  return null;
}
