import { useText } from "../../../preferences/preferencesContext";

export default function StudentRecipientPicker({ students, eligible, selected, onChange, quiz = false }) {
  const text = useText();
  const eligibleIds = new Set(eligible);
  const selectedIds = new Set(selected);
  const allSelected = eligible.length > 0 && selected.length === eligible.length;
  if (!students.length) return <p className="text-sm text-[color:var(--portal-danger-ink)]">{text("Chưa có sinh viên tham gia")}</p>;
  return (
    <div className="space-y-3">
      <label className="instructor-pick flex items-center gap-3 font-semibold">
        <input type="checkbox" checked={allSelected} disabled={!eligible.length}
          ref={(input) => { if (input) input.indeterminate = selected.length > 0 && !allSelected; }}
          onChange={(event) => onChange(event.target.checked ? eligible : [])} />
        {text("Chọn tất cả sinh viên", "Select all students")}
        <span className="text-sm font-normal text-portal-muted">{selected.length}/{eligible.length}</span>
      </label>
      {!eligible.length && (
        <p className="text-sm text-portal-muted">
          {quiz
            ? text("Tất cả sinh viên trong lớp đã nhận quiz này.", "All students in this class have received this quiz.")
            : text("Tất cả sinh viên trong lớp đã nhận bộ này.", "All students in this class have received this set.")}
        </p>
      )}
      <ul className="instructor-roster max-h-96 overflow-auto rounded-lg border">
        {students.map((student) => (
          <li key={student.id}>
            <label className="instructor-pick flex cursor-pointer items-center gap-3 p-3">
              <input type="checkbox" checked={selectedIds.has(student.userId)} disabled={!eligibleIds.has(student.userId)}
                onChange={(event) => onChange(event.target.checked
                  ? [...selected, student.userId] : selected.filter((id) => id !== student.userId))} />
              <span className="instructor-recipient inline-flex min-w-0 flex-wrap gap-x-3 wrap-anywhere">
                <span>{student.name}</span>
                <span className="text-sm text-portal-muted">{student.email}</span>
                {!eligibleIds.has(student.userId) && (
                  <span className="text-sm text-portal-muted">{quiz
                    ? text("Đã nhận quiz này", "Already received this quiz")
                    : text("Đã nhận bộ này", "Already received this set")}</span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
