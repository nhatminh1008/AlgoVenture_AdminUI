import { incidentIssues } from "../workspace/recoveryPolicy.js";

// A final export and an archive are independent. Never use gradebook.canExport as an archive gate.
export function archiveChecklist(book, text = vi => vi) {
  const open = book.works.filter(work => !work.archivedAt && ["Active", "Published"].includes(work.status));
  const blockers = [...(book.archiveBlockers ?? [])];
  const issues = open.map(work => {
    const id = work.id.slice(-8);
    const index = blockers.findIndex(item => item.includes(`(#${id})`));
    if (index >= 0) blockers.splice(index, 1);
    const kind = work.kind === "quiz" ? "Quiz" : text("Bộ thử thách", "Challenge set");
    const prefix = work.parentId ? text("Đợt bù", "Makeup") : kind;
    const action = work.blocker ? text(work.blocker) : text("Cần đóng hoặc hủy đợt.", "Close or cancel this assessment.");
    return { id: work.id, title: `${prefix} · ${work.title} · #${id}`, action };
  });
  for (const { id, title, action, student } of incidentIssues(book, text)) {
    const index = blockers.findIndex(item => item.includes(`(#${id.slice(-8)}) · ${student} · `));
    if (index >= 0) blockers.splice(index, 1);
    issues.push({ id, title, action });
  }
  return [...issues, ...blockers.map(message => ({ action: text(message) }))];
}
