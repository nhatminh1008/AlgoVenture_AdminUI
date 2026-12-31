import { useId } from "react";
import { useText } from "../../../preferences/preferencesContext";

export default function ClassroomWorkSettings({ values, setValues, disabled, required, quiz, deadline, datesOnly }) {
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
      {!datesOnly && quiz && <>
        <label className="block"><span className="field-label">{text("Thời lượng lượt (phút, tùy chọn)", "Time limit (minutes, optional)")}</span>
          <input type="number" className="field" disabled={disabled} min="1" step="1" value={values.durationMinutes ?? ""}
            onChange={event => update({ durationMinutes: event.target.value })} />
        </label>
        <p className="self-end pb-1 text-sm text-portal-muted">{text("Mỗi sinh viên có một lượt. Hệ thống đảo câu hỏi và lựa chọn. Nộp khi hết giờ hoặc đến hạn, tùy mốc đến trước.", "One attempt per student with shuffled questions and choices. The earlier of the timer or deadline ends the attempt.")}</p>
      </>}
      {!datesOnly && !quiz && <p className="text-sm text-portal-muted sm:col-span-2">
        {text("Sinh viên được chơi lại đến khi hết hạn hoặc giảng viên đóng bài. Mỗi chặng giữ điểm cao nhất.", "Students may replay until the deadline or closure. Each stage keeps its highest score.")}
      </p>}
    </div>
  );
}
