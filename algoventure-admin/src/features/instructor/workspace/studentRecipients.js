export function eligibleStudentIds(students, deliveredIds = []) {
  const delivered = new Set(deliveredIds);
  return students.map((student) => student.userId).filter((id) => !delivered.has(id));
}

export function selectedStudentIds(eligible, selection) {
  if (selection === null) return eligible;
  const selected = new Set(selection);
  return eligible.filter((id) => selected.has(id));
}
