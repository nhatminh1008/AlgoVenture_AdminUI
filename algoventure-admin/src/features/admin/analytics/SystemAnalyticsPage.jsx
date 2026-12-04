import { useText } from "../../../preferences/preferencesContext";
import { useSearchParams } from "react-router-dom";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { AdminPageHeader } from "../AdminPageHeader";
import { saveBlob } from "../../../api/apiClient";
import { roleLabels } from "../recordLabels.js";
import AnalyticsLogs from "./AnalyticsLogs";
import { getAdminAnalytics } from "./adminAnalyticsService";

export default function SystemAnalyticsPage() {
  const text = useText();
  const state = useApiDataWithErrorToast(getAdminAnalytics, null);
  const [params, setParams] = useSearchParams();
  const view = params.get("tab") === "interaction" ? "interaction" : "activity";

  function changeView(next) {
    setParams((previous) => {
      const updated = new URLSearchParams(previous);
      if (next === "activity") updated.delete("tab");
      else updated.set("tab", next);
      return updated;
    }, { preventScrollReset: true });
  }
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
          {text("Tải báo cáo JSON")}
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
      <AnalyticsLogs view={view} onViewChange={changeView} analyticsReady={Boolean(state.data)} />
    </div>
  );
}
