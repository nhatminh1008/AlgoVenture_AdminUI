import { useId } from "react";
import { useText } from "../../../preferences/preferencesContext";

export default function ClassroomWorkSettings({ values, setValues, disabled, required, quiz, deadline }) {
  const text = useText();
  const id = useId();
  const dateError = deadline?.error?.field === "due" ? deadline.error.message : "";
  const timeError = deadline?.error?.field === "dueTime" ? deadline.error.message : "";
  function update(changes) {
    setValues((previous) => ({ ...previous, ...changes }));
  }
  return (
    <div className="classroom-work-settings grid gap-4 sm:grid-cols-2">
      <div>
        <label className="field-label" htmlFor={`${id}-date`}>
          {required ? text("Hạn hoàn thành", "Due date") : text("Hạn hoàn thành (tùy chọn)", "Due date (optional)")}
        </label>
        <input id={`${id}-date`} type="date" className="field" value={values.due ?? ""} required={required} disabled={disabled}
          aria-invalid={dateError ? true : undefined} aria-describedby={dateError ? `${id}-date-error` : undefined}
          onInput={deadline ? (event) => deadline.onInput("due", event.currentTarget) : undefined}
          onChange={(event) => {
            const due = event.target.value;
            update(due ? { due } : { due, dueTime: "" });
          }} />
        {deadline && <p id={`${id}-date-error`} aria-live="polite" className="classroom-deadline-error text-sm not-empty:mt-1">{dateError && text(dateError)}</p>}
      </div>
      <div>
        <label className="field-label" htmlFor={`${id}-time`}>{text("Giờ hết hạn (UTC+7)", "Deadline time (UTC+7)")}</label>
        <input id={`${id}-time`} type="time" className="field" step="60" value={values.dueTime?.slice(0, 5) ?? ""}
          aria-invalid={timeError ? true : undefined} aria-describedby={`${timeError ? `${id}-time-error ` : ""}${id}-time-hint`}
          onInput={deadline ? (event) => deadline.onInput("dueTime", event.currentTarget) : undefined}
          disabled={disabled || !values.due} onChange={(event) => update({ dueTime: event.target.value })} />
        {deadline && <p id={`${id}-time-error`} aria-live="polite" className="classroom-deadline-error text-sm not-empty:mt-1">{timeError && text(timeError)}</p>}
        <p id={`${id}-time-hint`} className="mt-1 text-xs text-portal-muted">{text("Để trống để nhận bài đến hết ngày.", "Leave blank to accept work until the end of the day.")}</p>
      </div>
      <p className="text-sm text-portal-muted sm:col-span-2">{quiz
        ? text("Học viên được nộp quiz một lần.", "Learners can submit the quiz once.")
        : text("Học viên có một lượt bắt đầu mỗi màn hoặc chặng, kể cả khi thoát giữa chừng.", "Learners have one start per level or stage, including runs they leave early.")}</p>
    </div>
  );
}
