export function classroomLabels(classes, text = (vi) => vi) {
  const counts = new Map();
  for (const { name } of classes) counts.set(name, (counts.get(name) ?? 0) + 1);
  return new Map(classes.map(({ id, name, archivedAt }) => {
    const status = archivedAt ? text(" (Đã lưu trữ)", " (Archived)") : "";
    return [id, name + status + (counts.get(name) > 1 ? ` · ${id}` : "")];
  }));
}
