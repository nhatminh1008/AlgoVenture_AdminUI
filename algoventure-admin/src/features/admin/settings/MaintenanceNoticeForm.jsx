import { useRef, useState } from "react";
import { useAuth } from "../../../auth/useAuth";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import AdminConfirmDialog from "../AdminConfirmDialog";
import { announceMaintenance } from "./platformSettingsService";
import { pendingSchedule, scheduledNotice } from "./maintenanceSettings";

const empty = { start: "", end: "", message: "" };

export default function MaintenanceNoticeForm() {
  const { user } = useAuth();
  const text = useText();
  const toast = useActionToast();
  const [draft, setDraft] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const saving = useRef(false);

  async function send(confirmed) {
    if (saving.current) return;
    setError("");
    try {
      const payload = scheduledNotice(draft);
      if (!confirmed) {
        setConfirming(true);
        return;
      }
      saving.current = true;
      setBusy(true);
      const pending = pendingSchedule(user.id, payload);
      await announceMaintenance(pending.payload);
      pending.acknowledge();
      setDraft(empty);
      setConfirming(false);
      toast(text("Đã thông báo lịch bảo trì.", "Maintenance notice sent."));
    } catch (failure) {
      setError(failure.message);
      setConfirming(false);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <form className="panel space-y-4 p-6" onSubmit={event => { event.preventDefault(); void send(false); }}>
    <h2 className="text-lg font-semibold">{text("Thông báo lịch bảo trì", "Announce maintenance")}</h2>
    <p className="text-sm text-portal-muted">{text("Gửi lịch dự kiến cho giảng viên và sinh viên. Khi bắt đầu bảo trì, dùng công tắc bảo trì hệ thống.",
      "Notify instructors and learners in advance. Use the maintenance switch when the outage starts.")}</p>
    <fieldset className="grid gap-4 sm:grid-cols-2" disabled={busy}>
      <label><span className="field-label">{text("Từ (UTC+7)", "Start (UTC+7)")}</span>
        <input type="datetime-local" className="field" required value={draft.start}
          onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
      <label><span className="field-label">{text("Đến (UTC+7)", "End (UTC+7)")}</span>
        <input type="datetime-local" className="field" required value={draft.end}
          onChange={event => setDraft({ ...draft, end: event.target.value })} /></label>
      <label className="sm:col-span-2"><span className="field-label">{text("Nội dung", "Message")}</span>
        <textarea className="field" required maxLength={500} rows={3} value={draft.message}
          onChange={event => setDraft({ ...draft, message: event.target.value })} /></label>
    </fieldset>
    {error && <p role="alert" className="text-red-700">{text(error)}</p>}
    <button type="submit" className="btn-secondary" disabled={busy}>{text("Xem lại và gửi", "Review and send")}</button>
    {confirming && <AdminConfirmDialog title={text("Gửi lịch cho toàn bộ giảng viên và sinh viên?", "Notify all instructors and learners?")}
      confirmLabel={text("Gửi thông báo", "Send notice")} busy={busy} onConfirm={() => void send(true)} onClose={() => setConfirming(false)}>
      <p>{draft.start.replace("T", " ")} – {draft.end.replace("T", " ")} (UTC+7)</p>
      <p className="whitespace-pre-wrap wrap-anywhere">{draft.message}</p>
    </AdminConfirmDialog>}
  </form>;
}
