import { useText } from "../../../preferences/preferencesContext";

export default function LessonMaintenanceFields({ lesson, status, draft, onChange, errors }) {
  const text = useText();
  const current = lesson.sceneVersion ?? 1;
  const canReplace = lesson.status === "Unpublished" && current < 2147483647;
  const estimateError = errors.maintenanceEstimatedEndAt;
  const versionError = errors.sceneVersion || errors.compatibleWithPrevious;
  return <div className="mt-4 space-y-3 border-t border-portal-line pt-4">
    {status === "Unpublished" && <label className="block">
      <span className="field-label">{text("Dự kiến mở lại (UTC+7, tùy chọn)", "Estimated return (UTC+7, optional)")}</span>
      <input type="datetime-local" className="field" value={draft.estimatedEnd}
        aria-invalid={Boolean(estimateError)} aria-describedby={estimateError ? "lesson-end-error" : "lesson-end-hint"}
        onChange={e => onChange({ estimatedEnd: e.target.value })} />
      {estimateError ? <span id="lesson-end-error" role="alert" className="block text-sm text-red-700">{text(estimateError)}</span>
        : <span id="lesson-end-hint" className="mt-1 block text-sm text-portal-muted">
          {text("Giờ này sẽ hiện trong thông báo gửi cho giảng viên và sinh viên. Để trống nếu chưa xác định.",
            "Instructors and learners will see this time in their notice. Leave blank if unknown.")}
        </span>}
    </label>}
    <p className="text-sm">{text("Phiên bản màn chơi", "Scene version")} · <strong>{current}</strong>
      {" · "}{text("Tương thích từ phiên bản", "Compatible since version")} {lesson.minimumSceneVersion ?? 1}</p>
    {canReplace ? <>
      <label className="lesson-config-check admin-check-option">
        <input type="checkbox" checked={draft.replace}
          onChange={e => onChange({ replace: e.target.checked, compatible: true, nextVersion: current + 1 })} />
        {text("Thay màn chơi đã triển khai trên Unity", "Switch to a scene deployed in Unity")}
      </label>
      {draft.replace && <>
        <label className="block">
          <span className="field-label">{text("Phiên bản màn mới", "New scene version")}</span>
          <input className="field" type="number" min={current + 1} step="1" max="2147483647" required
            value={draft.nextVersion} onChange={e => onChange({ nextVersion: e.target.value })}
            aria-invalid={Boolean(versionError)} aria-describedby={versionError ? "lesson-version-error" : undefined} />
          {versionError && <span id="lesson-version-error" className="block text-sm text-red-700" role="alert">{text(versionError)}</span>}
        </label>
        <label className="block">
          <span className="field-label">{text("Lượt đang làm", "Attempts in progress")}</span>
          <select className="field" value={draft.compatible ? "compatible" : "incompatible"}
            onChange={e => onChange({ compatible: e.target.value === "compatible" })}>
            <option value="compatible">{text("Tương thích, có thể tiếp tục", "Compatible, can resume")}</option>
            <option value="incompatible">{text("Không tương thích, cần xác minh", "Incompatible, review required")}</option>
          </select>
        </label>
        {!draft.compatible && <p className="text-sm font-medium text-amber-800" role="alert">
          {text("Người học cần phiên bản Unity hỗ trợ màn mới. Các lượt dở trong lớp không thể tiếp tục sẽ chuyển sang xác minh sự cố. Điểm đã ghi nhận vẫn được giữ.",
            "Learners need a Unity client that supports the new scene. Incompatible classroom attempts will require incident review. Confirmed scores are preserved.")}
        </p>}
      </>}
    </> : lesson.status === "Publish" && <p className="text-sm text-portal-muted">
      {text("Bật và lưu trạng thái bảo trì trước khi thay màn chơi.", "Start maintenance and save before switching scenes.")}
    </p>}
  </div>;
}
