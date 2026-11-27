export function workSettings(values, quiz = false) {
  const allowRetake = values.allowRetake ?? true;
  return {
    dueTime: values.due ? values.dueTime?.trim() || null : null,
    maxAttempts: quiz && !allowRetake ? 1 : (values.maxAttempts === "" || values.maxAttempts == null
      ? null : Number(values.maxAttempts)),
    allowRetake,
  };
}

export function validAttemptLimit(limit) {
  return limit == null || (Number.isInteger(limit) && limit >= 1 && limit <= 100);
}

export function dueLabel(record) {
  if (!record.due) return "";
  return [record.due, record.dueTime?.slice(0, 5)].filter(Boolean).join(" ");
}
