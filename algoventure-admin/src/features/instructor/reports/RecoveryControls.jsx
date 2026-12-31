import { useText } from "../../../preferences/preferencesContext";
import { useClassrooms } from "../workspace/useClassrooms";
import { affectedWorks, pendingIncident } from "../workspace/recoveryPolicy";
import { workPath } from "../workspace/assessmentPolicy";
import InstructorLink from "../workspace/InstructorLink";

const transitions = {
  VERIFYING: ["Bắt đầu xác minh", "Start review"],
  CONFIRMED: ["Xác nhận sự cố không thể khôi phục", "Confirm unrecoverable system issue"],
  RESOLVED: ["Đã xử lý, không cần làm lại", "Resolved, no retake needed"],
  FINAL_LOSS: ["Kết luận mất kết quả cuối kỳ", "Finalize unrecoverable loss"],
};

const guidance = {
  VERIFYING: ["Khi đang xác minh, chưa cấp lượt thay thế, giao bù hoặc kết luận mất điểm.",
    "During review, do not grant another attempt, schedule a makeup or finalize a lost score."],
  CONFIRMED: ["Chỉ xác nhận sau khi đối chiếu biên nhận và không thể khôi phục. Bước này chưa cấp lượt hoặc giao bù.",
    "Confirm only after checking receipts and exhausting recovery options. This step does not issue a new attempt or a makeup."],
  RESOLVED: ["Chọn khi đã tìm lại kết quả hoặc đã xác minh không cần làm lại.",
    "Use when the result has been recovered or a retake is unnecessary."],
  FINAL_LOSS: ["Chỉ dùng khi đã hết thời gian làm bù. Giữ phần điểm và bằng chứng hoàn thành còn lại. Phần điểm đã mất được ghi 0.",
    "Use only when there is no time for a makeup. Keep recovered scores and completion evidence. Lost scores count as zero."],
};

export function IncidentTransition({ status, choices, onChange }) {
  const text = useText();
  if (!choices.length) return <p>{text("Không còn sự cố có thể xử lý.", "No further incident actions are available.")}</p>;
  return <div className="space-y-2">
    <label className="block">
      <span className="field-label">{text("Bước xử lý", "Incident action")}</span>
      <select className="field" value={status} onChange={event => onChange(event.target.value)}>
        {choices.map(option => <option key={option} value={option}>{text(...transitions[option])}</option>)}
      </select>
    </label>
    <p className="text-sm text-portal-muted">{text(...guidance[status])}</p>
  </div>;
}

export function ImpactSummary({ work, works, action }) {
  const text = useText();
  const affected = affectedWorks(work, works, action);
  const people = new Set(affected.flatMap(item => item.recipientUserIds));
  const attempts = affected.reduce((count, item) => count + (item.runningAttemptCount ?? 0), 0);
  return <section className="rounded-lg border border-portal-line p-3 text-sm">
    <h3 className="font-semibold">{text("Phạm vi ảnh hưởng", "Affected assessments")}</h3>
    <p className="mt-1">
      {text("Số đợt", "Assessments")} · {affected.length} &nbsp; {text("Người nhận", "Recipients")} · {people.size}
      &nbsp; {text("Lượt sẽ dừng", "Attempts to stop")} · {attempts}
    </p>
    {affected.length > 1 && <ul className="mt-2 divide-y divide-portal-line">
      {affected.map(item => <li key={item.id} className="wrap-anywhere py-2">
        <strong>{item.parentId ? text("Đợt bù", "Makeup") : text("Bài gốc", "Original")} · {item.title}</strong> · #{item.id.slice(-8)}
        <span className="block text-portal-muted">{text("Người nhận", "Recipients")} · {item.recipientUserIds.length}
          &nbsp; {text("Lượt sẽ dừng", "Attempts to stop")} · {item.runningAttemptCount ?? 0}</span>
      </li>)}
    </ul>}
  </section>;
}

function stagesLabel(stages, lessonName, text) {
  return Object.entries(stages ?? {}).map(([lesson, levels]) =>
    lessonName(lesson) + " · " + levels.map(level => text(`Chặng ${level}`, `Stage ${level}`)).join(" → ")
  ).join(" / ");
}

export function IncidentStages({ result }) {
  const text = useText();
  const { lessonName } = useClassrooms();
  if (!pendingIncident(result)) return null;
  const affected = stagesLabel(result.incidentStages, lessonName, text);
  return affected ? <span className="block text-xs text-portal-muted">{affected}</span> : null;
}

export function ReplacementStages({ result }) {
  const text = useText();
  const { lessonName } = useClassrooms();
  if (!result?.replacement) return null;
  const stages = stagesLabel(result.replacementStages, lessonName, text);
  return <span className="block text-xs text-portal-muted">
    {text("Đã cấp lượt thay thế", "Replacement granted")}{stages && " · " + stages}
  </span>;
}

export function RecoveryScope({ work, groups, selectedGroup, onChange }) {
  const text = useText();
  const { lessonName } = useClassrooms();
  if (!groups.length) return <p className="text-sm text-portal-muted">
    {text("Chặng đã giao", "Assigned stages")} · {stagesLabel(work.stages, lessonName, text)}
  </p>;
  const label = text("Chặng đã xác nhận có sự cố", "Confirmed affected stages");
  if (groups.length === 1) return <p className="text-sm">{label} · {stagesLabel(groups[0].stages, lessonName, text)}</p>;
  return <label className="block">
    <span className="field-label">{label}</span>
    <select className="field" value={selectedGroup?.key ?? ""} onChange={event => onChange(event.target.value)}>
      {!selectedGroup && <option value="">{text("Chọn lại", "Select again")}</option>}
      {groups.map(group => <option key={group.key} value={group.key}>
        {stagesLabel(group.stages, lessonName, text)} ({group.students.length})
      </option>)}
    </select>
    <span className="text-sm text-portal-muted">{text("Mỗi lần chỉ chọn sinh viên bị ảnh hưởng ở cùng các chặng.",
      "Select students with the same affected stages for each request.")}</span>
  </label>;
}

export function MakeupInfo({ classId, work, works }) {
  const text = useText();
  const { lessonName } = useClassrooms();
  const root = works.find(item => item.id === work.parentId);
  const children = works.filter(item => item.parentId === work.id);
  if (!work.parentId && !children.length) return null;
  const link = item => <InstructorLink className="font-medium underline" to={workPath(classId, item.id)}>
    {item.title} · #{item.id.slice(-8)}
  </InstructorLink>;
  const stages = stagesLabel(work.stages, lessonName, text);
  return <aside className="space-y-1 rounded-lg border border-portal-line p-3 text-sm wrap-anywhere">
    {work.parentId ? <>
      <p className="font-semibold">{["Active", "Published"].includes(work.status)
        ? text("Lỗi hệ thống, cần làm bù", "System issue, makeup required")
        : text("Đợt bù do lỗi hệ thống", "System incident makeup")}</p>
      <p>{text("Bài gốc", "Original assessment")} · {root ? link(root) : "#" + work.parentId.slice(-8)}</p>
      {stages && <p>{text("Chặng làm bù", "Makeup stages")} · {stages}</p>}
      {work.makeupReason && <p>{text("Lý do làm bù", "Makeup reason")} · {work.makeupReason}</p>}
    </> : <>
      <h3 className="font-semibold">{text("Đợt bù liên kết", "Linked makeups")}</h3>
      {children.map(item => <p key={item.id}>{link(item)}
        {item.status === "Canceled" && text(" · Đã hủy", " · Canceled")}</p>)}
    </>}
    <p className="text-portal-muted">{work.kind === "quiz"
      ? text("Tính một lần cho bài gốc theo điểm quiz hợp lệ cao nhất.", "Only the highest valid quiz score counts toward the original assessment.")
      : text("Tính một lần cho bài gốc theo điểm hợp lệ cao nhất từng chặng.", "The best valid score for each stage counts once toward the original assessment.")}</p>
  </aside>;
}
