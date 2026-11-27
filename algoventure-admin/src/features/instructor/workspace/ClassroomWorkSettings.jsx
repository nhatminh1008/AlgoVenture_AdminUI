import { useText } from "../../../preferences/preferencesContext";

export default function ClassroomWorkSettings({ values, onChange, disabled, required, quiz }) {
  const text = useText();
  const allowRetake = values.allowRetake ?? true;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label>
        <span className="field-label">
          {required ? text("Hạn hoàn thành", "Due date") : text("Hạn hoàn thành (tùy chọn)", "Due date (optional)")}
        </span>
        <input type="date" className="field" value={values.due ?? ""} required={required} disabled={disabled}
          onChange={(event) => onChange("due", event.target.value)} />
      </label>
      <label>
        <span className="field-label">{text("Giờ hết hạn (UTC+7)", "Deadline time (UTC+7)")}</span>
        <input type="time" className="field" step="60" value={values.dueTime?.slice(0, 5) ?? ""}
          disabled={disabled || !values.due} onChange={(event) => onChange("dueTime", event.target.value)} />
        <span className="mt-1 block text-xs text-portal-muted">{text("Để trống để nhận bài đến hết ngày.", "Leave blank to accept work until the end of the day.")}</span>
      </label>
      <label>
        <span className="field-label">{text("Số lượt tối đa", "Maximum attempts")}</span>
        <input type="number" className="field" min="1" max="100" step="1"
          placeholder={text("Không giới hạn", "Unlimited")} value={quiz && !allowRetake ? 1 : (values.maxAttempts ?? "")}
          disabled={disabled || (quiz && !allowRetake)} onChange={(event) => onChange("maxAttempts", event.target.value)} />
        <span className="mt-1 block text-xs text-portal-muted">{quiz
          ? text("Tính theo lượt nộp thành công.", "Counts submitted quiz attempts.")
          : text("Tính khi bắt đầu mỗi màn hoặc mỗi chặng được cấp riêng.", "Counts each start per level or separately issued stage.")}</span>
      </label>
      <label className="instructor-pick flex items-center gap-3 self-start pt-6">
        <input type="checkbox" checked={allowRetake} disabled={disabled}
          onChange={(event) => onChange("allowRetake", event.target.checked)} />
        <span>{quiz ? text("Cho làm lại sau khi nộp", "Allow retakes after submission")
          : text("Cho chơi lại sau khi hoàn thành", "Allow replay after completion")}</span>
      </label>
    </div>
  );
}
