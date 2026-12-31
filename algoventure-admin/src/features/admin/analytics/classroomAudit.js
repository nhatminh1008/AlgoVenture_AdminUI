// Removal reasons are authored text. A comma, '=' or '>' inside the text is not an audit field.
export function classroomAuditDetails({ action, changedFields = [] }) {
  if (!["classroom.remove", "classroom.allow_return"].includes(action)) return null;
  const fields = changedFields ?? [];
  const classEntry = fields.find(field => field.startsWith("class="));
  const reasonAt = fields.findIndex(field => field.startsWith("reason="));
  return {
    classId: classEntry?.slice("class=".length),
    // Older servers split the free-text reason on commas. It is the last field for this event.
    reason: reasonAt >= 0 ? fields.slice(reasonAt).join(",").slice("reason=".length) : undefined,
  };
}

export function assessmentAuditDetails({ action, changedFields }) {
  if (!["work.incident", "work.close", "work.cancel", "work.makeup", "work.replacement",
    "quiz.answers.publish", "quiz.answers.withdraw"].includes(action)) return null;
  const fields = changedFields ?? [];
  const reasonAt = fields.findIndex(field => field.startsWith("reason="));
  const metadata = reasonAt < 0 ? fields : fields.slice(0, reasonAt);
  const value = prefix => metadata.find(field => field.startsWith(prefix))?.slice(prefix.length);
  return {
    workId: value("id="), userId: value("user="), status: value("status="),
    parentId: value("parent="), count: value("count="),
    reason: reasonAt >= 0 ? fields.slice(reasonAt).join(",").slice("reason=".length) : undefined,
  };
}
