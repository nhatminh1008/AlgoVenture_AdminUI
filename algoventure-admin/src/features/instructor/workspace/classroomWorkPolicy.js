export function workSettings(values) {
  return { dueTime: values.due ? values.dueTime?.trim() || null : null };
}

export function dueLabel(record) {
  if (!record.due) return "";
  return [record.due, record.dueTime?.slice(0, 5)].filter(Boolean).join(" ");
}
