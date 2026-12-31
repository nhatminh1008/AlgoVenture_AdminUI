import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useApiData } from "../../../shared/hooks/useApiData";
import { listNotices, readNotice } from "./assessmentService";
import { watchVisibleData } from "../../../shared/hooks/watchVisibleData";
import { useReportTime } from "../reports/reportTime";

export default function InstructorNotices() {
  const text = useText();
  const toast = useActionToast();
  const reportTime = useReportTime();
  const { data, setData, refresh, error, loading } = useApiData(listNotices, []);
  const [busy, setBusy] = useState("");
  const paused = loading || Boolean(busy);
  useEffect(() => watchVisibleData(refresh, { poll: true, paused }), [refresh, paused]);

  async function markRead(id) {
    if (busy) return;
    setBusy(id);
    try {
      await readNotice(id);
      setData(items => items.map(row => row.id === id ? { ...row, read: true } : row));
    } catch (failure) {
      toast(failure.message, true);
    } finally { setBusy(""); }
  }

  const retry = error && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm">
    <span>{text("Chưa cập nhật được thông báo hệ thống.", "System notices could not be refreshed.")}</span>
    <button type="button" disabled={paused} className="btn-secondary" onClick={refresh}>
      {text("Tải lại thông báo hệ thống", "Retry system notices")}</button>
  </div>;
  if (error && !data.length) return retry;
  if (!data.length) return null;
  const unread = data.filter(item => !item.read).length;
  return <>{retry}<details className="panel mx-auto mb-5 max-w-6xl px-4 py-3">
    <summary className="cursor-pointer text-sm font-semibold">
      <Bell className="mr-2 inline" size={16} />{text("Thông báo hệ thống", "System notices")}
      {!!unread && <span className="ml-3 instructor-badge">{unread} {text("chưa đọc", "unread")}</span>}
    </summary>
    <button type="button" onClick={refresh} disabled={paused} className="btn-row-action mt-3">{text("Làm mới", "Refresh")}</button>
    <ul className="mt-3 max-h-80 divide-y divide-portal-line overflow-y-auto">
      {data.map(item => <li key={item.id} className="space-y-2 py-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <strong>{item.title}</strong><time className="text-portal-muted">{reportTime(item.createdAt)} (UTC+7)</time>
        </div>
        <p className="whitespace-pre-wrap wrap-anywhere">{item.message}</p>
        {!item.read && <button type="button" className="btn-row-action" disabled={Boolean(busy)} onClick={() => void markRead(item.id)}>
          {text("Đánh dấu đã đọc", "Mark as read")}
        </button>}
      </li>)}
    </ul>
  </details></>;
}
