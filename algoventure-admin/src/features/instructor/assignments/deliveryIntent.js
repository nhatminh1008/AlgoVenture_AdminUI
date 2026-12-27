export function pendingDelivery(storage, instructorId, classroomId, values, createId = () => crypto.randomUUID()) {
  const kind = values.quizTemplateId ? "pending-quiz-delivery" : "pending-delivery";
  const key = `algoventure.${kind}:` + JSON.stringify([
    instructorId, classroomId, values.quizTemplateId ?? values.assignmentTemplateId, values.due, [...values.recipientUserIds].sort(),
    values.dueTime ?? null,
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

// The original key already contains the complete quiz payload. Recover it before
// applying today's roster or deadline defaults, including keys from older tabs.
export function unresolvedQuizDelivery(storage, instructorId, classroomId, templateId) {
  const prefix = "algoventure.pending-quiz-delivery:";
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
    const [owner, room, quizTemplateId, due, recipientUserIds, dueTime] = fields;
    if (owner !== instructorId || room !== classroomId || quizTemplateId !== templateId) continue;
    const id = storage.getItem(key);
    if (id && Array.isArray(recipientUserIds) && recipientUserIds.length) {
      return { ...intentFor(storage, key, id), values: { quizTemplateId, due, recipientUserIds, dueTime } };
    }
  }
  return null;
}
