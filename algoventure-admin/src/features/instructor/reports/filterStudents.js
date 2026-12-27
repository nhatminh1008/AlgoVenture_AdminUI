export function filterStudents(rows, query) {
  const search = query.trim().toLocaleLowerCase();
  if (!search) return rows;
  return rows.filter((row) => (
    `${row.name} ${row.email}`.toLocaleLowerCase().includes(search)
  ));
}
