import { useCallback, useRef, useState } from "react";
import { Archive, RotateCcw } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import AdminDetailsDialog from "../../admin/AdminDetailsDialog";
import { loadGradebook, setClassArchived, updateMembership } from "../workspace/assessmentService";
import { mayManageClass, workPath } from "../workspace/assessmentPolicy";
import InstructorLink from "../workspace/InstructorLink";
import { archiveChecklist } from "./archiveChecklist";

function ClassAction({ children, style, ...props }) {
  const [opened, setOpened] = useState(false);
  return <>
    <button className={style} type="button" onClick={() => setOpened(true)}>{children}{props.label}</button>
    {opened && <ActionDialog {...props} onClose={() => setOpened(false)} />}
  </>;
}

function ArchiveReview({ request, issues, classId, onClose }) {
  const text = useText();
  if (request.loading) return <p role="status">{text("Đang kiểm tra các đợt giao…", "Checking assessments…")}</p>;
  if (request.error || !request.data) return <div role="alert" className="space-y-2">
    <p>{text("Chưa kiểm tra được các đợt giao.", "Could not verify the assessments.")}</p>
    <button type="button" className="btn-secondary" onClick={request.refresh}>{text("Thử lại")}</button>
  </div>;
  if (!issues.length) return <p role="status">
    {text("Đã kiểm tra", "Checked")} {request.data.works.length} {text("đợt giao. Không còn việc cần xử lý.", "assessments. No outstanding items.")}
  </p>;
  return <div role="alert" className="space-y-3">
    <p className="font-semibold">{text("Cần xử lý trước khi lưu trữ", "Resolve before archiving")}</p>
    <ul className="space-y-2">{issues.map(({ id, title, action }, index) => <li key={index} className="wrap-anywhere">
      {id && <InstructorLink className="font-medium underline" to={workPath(classId, id)} onClick={onClose}>{title}</InstructorLink>}
      <p>{action}</p>
    </li>)}</ul>
    <button type="button" className="btn-secondary" onClick={request.refresh}>{text("Kiểm tra lại", "Check again")}</button>
  </div>;
}

function ActionDialog({ label, description, execute, reasonRequired, onClose, reload, archiveId }) {
  const text = useText();
  const toast = useActionToast();
  const check = useApiDataWithErrorToast(useCallback(() => archiveId ? loadGradebook(archiveId) : null, [archiveId]), null);
  const issues = archiveId && check.data ? archiveChecklist(check.data, text) : [];
  const blocked = archiveId && (!check.data || check.error || check.loading || issues.length > 0);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (blocked || submitting.current || (reasonRequired && !reason.trim())) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await execute(reason.trim());
      onClose();
      toast(text("Đã cập nhật lớp học.", "Classroom updated."));
      await reload();
    } catch (failure) {
      setError(failure.message);
      if ([403, 404, 409].includes(failure.status)) {
        if (archiveId) await check.refresh();
        await reload();
      }
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }

  return <AdminDetailsDialog title={label} onClose={onClose} closeDisabled={busy}>
    <form className="space-y-5" onSubmit={submit}>
      <p className="wrap-anywhere">{description}</p>
      {archiveId && <ArchiveReview request={check} issues={issues} classId={archiveId} onClose={onClose} />}
      {reasonRequired && <label className="block">
        <span className="field-label">{text("Lý do loại khỏi lớp *", "Reason for removal *")}</span>
        <textarea className="field" required maxLength={1000} rows={3} value={reason} disabled={busy}
          onChange={event => setReason(event.target.value)} />
      </label>}
      {error && <p role="alert" className="text-red-700">{text(error)}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn-secondary" type="button" disabled={busy} onClick={onClose}>{text("Quay lại", "Back")}</button>
        <button className="btn-primary" type="submit" disabled={Boolean(blocked) || busy || (reasonRequired && !reason.trim())}>
          {busy ? text("Đang lưu…") : label}
        </button>
      </div>
    </form>
  </AdminDetailsDialog>;
}

export function ClassArchiveAction({ classroom, reload }) {
  const text = useText();
  if (classroom.lockedAt) return null;
  const archived = Boolean(classroom.archivedAt);
  return <ClassAction key={String(archived)} reload={reload} archiveId={archived ? null : classroom.id}
    style="btn-secondary" label={archived ? text("Khôi phục lớp", "Restore class") : text("Lưu trữ lớp", "Archive class")}
    description={archived
      ? text(`Khôi phục lớp “${classroom.name}”? Mã cũ vẫn hết hiệu lực. Những đợt đã kết thúc và tệp điểm đã xuất vẫn giữ nguyên.`,
        `Restore “${classroom.name}”? Old join codes remain invalid. Completed assessments and final exports remain unchanged.`)
      : text(`Lưu trữ lớp “${classroom.name}”? Hãy đóng hoặc hủy mọi đợt, kể cả đợt bù, và xử lý hết sự cố trước khi lưu trữ. Mã tham gia hiện tại sẽ hết hiệu lực.`,
        `Archive “${classroom.name}”? Resolve all incidents and close or cancel every assessment, including makeups. The current join code will expire.`)}
    execute={() => setClassArchived(classroom.id, !archived)}>
    {archived ? <RotateCcw size={16} /> : <Archive size={16} />}
  </ClassAction>;
}

export function RemoveMember({ classroom, member, reload }) {
  const text = useText();
  if (!member.userId || !mayManageClass(classroom)) return null;
  const identity = `${member.name} (${member.email})`;
  return <ClassAction reload={reload} style="btn-row-action btn-row-action-danger" reasonRequired
    label={text("Loại khỏi lớp", "Remove from class")}
    description={text(`Loại vĩnh viễn ${identity} khỏi lớp “${classroom.name}”? Toàn bộ điểm trong lớp sẽ về 0. Lượt đang làm sẽ dừng, không tự nộp. Sinh viên không thể tham gia lại lớp này.`,
      `Permanently remove ${identity} from “${classroom.name}”? All grades in this class become zero. Active attempts stop without submission. This student can never rejoin this class.`)}
    execute={reason => updateMembership(classroom.id, member.userId, true, reason)} />;
}

export function Departures({ classroom, data, reload }) {
  const text = useText();
  return <section className="panel mt-5 space-y-3 p-5">
    <h2 className="font-semibold">{text("Sinh viên đã rời lớp", "Former members")}</h2>
    {!data.length ? <p className="text-sm text-portal-muted">{text("Chưa có sinh viên rời lớp.", "No former members.")}</p>
      : <ul className="divide-y divide-portal-line">{data.map(row => <li key={row.userId}
        className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0 wrap-anywhere">
          <strong>{row.name}</strong> · {row.email}
          <p className="text-sm text-portal-muted">{row.removed
            ? text("Đã loại vĩnh viễn", "Permanently removed")
            : row.allowed ? text("Đã cho phép dùng mã để vào lại", "Can rejoin with a valid code") : text("Tự rời lớp", "Left voluntarily")}
            {row.reason && ` · ${row.reason}`}</p>
        </div>
        {mayManageClass(classroom) && !row.removed && !row.allowed && <ClassAction reload={reload}
          label={text("Cho phép vào lại", "Allow re-entry")} style="btn-secondary"
          description={text(`Cho phép ${row.name} dùng mã hợp lệ để trở lại lớp? Kết quả cũ còn hiệu lực sẽ hiển thị khi sinh viên tham gia lại.`,
            `Allow ${row.name} to rejoin with a valid code? Their valid grades return when they rejoin.`)}
          execute={() => updateMembership(classroom.id, row.userId, false)} />}
      </li>)}</ul>}
  </section>;
}
