import { useActionToast } from "../../../shared/components/useActionToast";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import Appearance from "../../../preferences/Appearance";
import { useState } from "react";
import { getPlatformSettings, getPortalExport, updatePlatformSettings } from "./platformSettingsService";
import { maintenanceChange, maintenanceLocalTime } from "./maintenanceSettings.js";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { saveBlob } from "../../../api/apiClient";
import { AdminPageHeader } from "../AdminPageHeader";
import AdminConfirmDialog from "../AdminConfirmDialog";
import { vietnamTimeZone } from "../../../shared/timeZone.js";

const topics = [["array", "Array"], ["linked", "Linked List"], ["stack", "Stack"], ["queue", "Queue"], ["tree", "Tree"], ["graph", "Graph"]];

export default function PlatformSettingsPage() {
  const text = useText();
  const locale = useLocale();
  const toast = useActionToast();
  const state = useApiDataWithErrorToast(getPlatformSettings, null);
  const [draft, setDraft] = useState(null);
  const [topicDraft, setTopicDraft] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const current = state.data?.maintenanceState ?? {enabled: state.data?.maintenance};
  const values = draft ?? {reason: current.reason ?? "", end: current.enabled ? maintenanceLocalTime(current.estimatedEndAt) : ""};
  const names = topicDraft ?? state.data?.topicNames ?? {};
  const at = (value) => value ? new Date(value).toLocaleString(locale, {timeZone: vietnamTimeZone}) : text("Chưa có", "Not recorded");

  function requestMaintenance(enabled) {
    const change = maintenanceChange(enabled, values.reason, values.end);
    setErrors(change.errors);
    if (Object.keys(change.errors).length) return;
    setConfirmation(change.payload);
  }
  async function confirmMaintenance() {
    if (isSubmitting || !confirmation) return;
    setIsSubmitting(true);
    try {
      state.setData(await updatePlatformSettings(confirmation));
      setDraft(null);
      setConfirmation(null);
      setErrors({});
      toast(confirmation.maintenance ? text("Đã bật hoặc cập nhật bảo trì.", "Maintenance enabled or updated.")
        : text("Đã tắt bảo trì. Người chơi có thể kết nối lại.", "Maintenance disabled. Players can reconnect."));
    } catch (failure) {
      setErrors(failure.fields ?? {});
      if (failure.fields) setConfirmation(null);
      toast(failure.message, true);
    } finally { setIsSubmitting(false); }
  }
  async function saveTopics(event) {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      state.setData(await updatePlatformSettings({topicNames: names}));
      setTopicDraft(null);
      toast(text("Đã lưu tên nhóm bài.", "Topic names saved."));
    } catch (failure) { toast(failure.message, true); }
    finally { setIsSubmitting(false); }
  }
  async function download() {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const data = await getPortalExport();
      saveBlob(new Blob([JSON.stringify(data, null, 2)], {type: "application/json"}), "portal-export.json");
    } catch (failure) { toast(failure.message, true); }
    finally { setIsSubmitting(false); }
  }
  return <div className="mx-auto max-w-3xl space-y-6">
    <AdminPageHeader title="Settings" />
    <Appearance />
    <ApiFeedback state={state} />
    {state.data && <>
      <section className="panel space-y-5 p-6" aria-labelledby="maintenance-heading">
        <div className="flex items-center justify-between gap-4">
          <div><h2 id="maintenance-heading" className="text-lg font-semibold">{text("Bảo trì hệ thống", "System maintenance")}</h2>
            <p>{current.enabled ? text("Đang bảo trì", "Under maintenance") : text("Hệ thống đang hoạt động", "System available")}</p></div>
          <button type="button" role="switch" aria-checked={Boolean(current.enabled)} aria-label={text("Chế độ bảo trì", "Maintenance mode")}
            className="admin-feature-switch" disabled={isSubmitting} onClick={() => requestMaintenance(!current.enabled)}><span aria-hidden="true" /></button>
        </div>
        <p>{text("Bảo trì áp dụng cả với người đang chơi. API gameplay và học tập bị chặn; quản trị viên vẫn sử dụng Portal để quản lý và tắt bảo trì.",
          "Maintenance also affects active players. Gameplay and learning APIs are blocked; administrators can still manage the Portal and disable maintenance.")}</p>
        <label className="block"><span className="field-label">{text("Lý do bảo trì *", "Maintenance reason *")}</span>
          <textarea className="field" rows={3} maxLength={500} value={values.reason} disabled={isSubmitting}
            aria-invalid={Boolean(errors.maintenanceReason)} aria-describedby={errors.maintenanceReason ? "maintenance-reason-error" : undefined}
            onChange={(event) => {setDraft({...values, reason: event.target.value}); setErrors({...errors, maintenanceReason: undefined});}} />
        </label>
        {errors.maintenanceReason && <p id="maintenance-reason-error" role="alert" className="text-red-700">{text(errors.maintenanceReason)}</p>}
        <label className="block"><span className="field-label">{text("Kết thúc dự kiến (không bắt buộc, UTC+7)", "Estimated end (optional, UTC+7)")}</span>
          <input className="field" type="datetime-local" value={values.end} disabled={isSubmitting}
            aria-invalid={Boolean(errors.maintenanceEstimatedEndAt)} aria-describedby={errors.maintenanceEstimatedEndAt ? "maintenance-end-error" : undefined}
            onChange={(event) => {setDraft({...values, end: event.target.value}); setErrors({...errors, maintenanceEstimatedEndAt: undefined});}} />
        </label>
        {errors.maintenanceEstimatedEndAt && <p id="maintenance-end-error" role="alert" className="text-red-700">{text(errors.maintenanceEstimatedEndAt)}</p>}
        <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt>{text("Bắt đầu gần nhất", "Last started")}</dt><dd>{at(current.startedAt)}</dd></div>
          <div><dt>{text("Cập nhật trạng thái gần nhất", "Last status change")}</dt><dd>{at(current.updatedAt)}</dd></div></dl>
        {current.enabled && <button type="button" className="btn-secondary" disabled={isSubmitting} onClick={() => requestMaintenance(true)}>
          {text("Cập nhật thông tin bảo trì", "Update maintenance details")}</button>}
      </section>
      <form onSubmit={saveTopics} className="admin-form panel space-y-5 p-6">
        <fieldset className="grid gap-4 sm:grid-cols-2" disabled={isSubmitting}>
          <legend className="field-label">{text("Tên nhóm bài trong Unity", "Unity topic names")}</legend>
          {topics.map(([id, name]) => <label key={id}><span className="field-label">{name}</span>
            <input className="field" maxLength={100} placeholder={name} value={names[id] ?? ""} onChange={(event) => {
              const next = {...names, [id]: event.target.value}; if (!event.target.value.trim()) delete next[id]; setTopicDraft(next);
            }} /></label>)}
        </fieldset>
        <button className="btn-primary" disabled={isSubmitting}>{text("Lưu tên nhóm bài", "Save topic names")}</button>
      </form>
      <button type="button" className="btn-secondary" disabled={isSubmitting} onClick={download}>{text("Xuất dữ liệu portal (JSON)")}</button>
    </>}
    {confirmation && <AdminConfirmDialog title={confirmation.maintenance ? text("Xác nhận bảo trì", "Confirm maintenance") : text("Tắt bảo trì", "Disable maintenance")}
      confirmLabel={confirmation.maintenance ? text("Xác nhận", "Confirm") : text("Tắt bảo trì", "Disable maintenance")}
      busy={isSubmitting} onConfirm={confirmMaintenance} onClose={() => {if (!isSubmitting) setConfirmation(null);}}>
      <p>{confirmation.maintenance ? text("Người đang chơi cũng sẽ được đưa đến màn bảo trì. Không thể bắt đầu hoặc nộp bài mới; dữ liệu đã được máy chủ xác nhận được giữ nguyên.",
        "Active players will also move to the maintenance screen. Starting or submitting new work is blocked; server-confirmed data is retained.")
        : text("Người chơi có thể kết nối lại sau khi cấu hình được làm mới. Không tự tiếp tục lượt chơi cũ.",
          "Players can reconnect after refreshing configuration. Previous attempts will not resume automatically.")}</p>
      {confirmation.maintenance && <p className="whitespace-pre-wrap break-words">{confirmation.maintenanceReason}</p>}
    </AdminConfirmDialog>}
  </div>;
}
