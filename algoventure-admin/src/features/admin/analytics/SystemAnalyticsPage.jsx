import { useText } from "../../../preferences/preferencesContext";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { AdminPageHeader } from "../AdminPageHeader";
import { saveBlob } from "../../../api/apiClient";
import { roleLabels } from "../recordLabels.js";
import { Link, useSearchParams } from "react-router-dom";
import InteractionLogs from "./InteractionLogs";
import AnalyticsLogs from "./AnalyticsLogs";
import { getAdminAnalytics } from "./adminAnalyticsService";

export default function SystemAnalyticsPage() {
  const text = useText();
  const [params] = useSearchParams();
  const interactions = params.get("view") === "game";
  const state = useApiDataWithErrorToast(getAdminAnalytics, null);
  return (
    <div className="mx-auto max-w-6xl">
      <AdminPageHeader title={text("Phân tích hệ thống")}>
        <button
          disabled={!state.data}
          className="btn-secondary"
          onClick={() =>
            saveBlob(
              new Blob([JSON.stringify(state.data, null, 2)], {
                type: "application/json",
              }),
              "system-analytics.json",
            )
          }
        >
          {text("Tải tổng quan và 50 hoạt động gần nhất (JSON)", "Download overview and 50 recent events (JSON)")}
        </button>
      </AdminPageHeader>
      <ApiFeedback state={state} />
      {state.data && (
        <dl className="admin-summary">
          {state.data.roles.map((role) => (
            <div key={role.name}>
              <dt>{text(roleLabels[role.name] || role.name)}</dt><dd>{role.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {state.data?.interactionLogsAvailable && <nav className="mb-4 flex flex-wrap gap-2" aria-label={text("Loại nhật ký", "Log type")}>
        <Link to="/admin/analytics" className={interactions ? "btn-secondary" : "btn-primary"}
          aria-current={!interactions ? "page" : undefined}>{text("Nhật ký quản trị", "Administration log")}</Link>
        <Link to="/admin/analytics?view=game" className={interactions ? "btn-primary" : "btn-secondary"}
          aria-current={interactions ? "page" : undefined}>{text("Tương tác trong game", "Game interactions")}</Link>
      </nav>}
      {interactions ? state.data && (state.data.interactionLogsAvailable ? <InteractionLogs /> :
        <div className="panel p-5">
          <p>{text("Máy chủ chưa bật nhật ký tương tác trong game.", "Game interaction logging is not configured.")}</p>
          <Link className="underline" to="/admin/analytics">{text("Nhật ký quản trị", "Administration log")}</Link>
        </div>) :
        <AnalyticsLogs analyticsReady={Boolean(state.data)} eventKinds={state.data?.eventKinds} refreshOverview={state.refresh} />}
    </div>
  );
}
