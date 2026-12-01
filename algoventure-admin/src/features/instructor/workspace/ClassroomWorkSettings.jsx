import { useText } from "../../../preferences/preferencesContext";

export default function ClassroomWorkSettings({ values, setValues, disabled, required, quiz }) {
  const text = useText();
  function update(changes) {
    setValues((previous) => ({ ...previous, ...changes }));
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label>
        <span className="field-label">
          {required ? text("Hạn hoàn thành", "Due date") : text("Hạn hoàn thành (tùy chọn)", "Due date (optional)")}
        </span>
        <input type="date" className="field" value={values.due ?? ""} required={required} disabled={disabled}
          onChange={(event) => {
            const due = event.target.value;
            update(due ? { due } : { due, dueTime: "" });
          }} />
      </label>
      <label>
        <span className="field-label">{text("Giờ hết hạn (UTC+7)", "Deadline time (UTC+7)")}</span>
        <input type="time" className="field" step="60" value={values.dueTime?.slice(0, 5) ?? ""}
          disabled={disabled || !values.due} onChange={(event) => update({ dueTime: event.target.value })} />
        <span className="mt-1 block text-xs text-portal-muted">{text("Để trống để nhận bài đến hết ngày.", "Leave blank to accept work until the end of the day.")}</span>
      </label>
      <p className="text-sm text-portal-muted sm:col-span-2">{quiz
        ? text("Học viên được nộp quiz một lần.", "Learners can submit the quiz once.")
        : text("Học viên có một lượt bắt đầu mỗi màn hoặc chặng, kể cả khi thoát giữa chừng.", "Learners have one start per level or stage, including runs they leave early.")}</p>
    </div>
  );
}
