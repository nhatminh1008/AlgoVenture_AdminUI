import { useLocale, useText } from "../../../preferences/preferencesContext";
import { vietnamTimeZone } from "../../../shared/timeZone.js";
import Pagination from "../../../shared/components/Pagination";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { AdminPageHeader } from "../AdminPageHeader";
import RecordTable from "../../../shared/components/RecordTable";
import { saveBlob } from "../../../api/apiClient";
import { actionLabel, roleLabels } from "../recordLabels.js";
import { getAdminAnalytics } from "./adminAnalyticsService";
const fieldLabels = {
  name: "Họ tên", email: "Email", username: "Tên đăng nhập", role: "Vai trò", status: "Trạng thái",
  dateOfBirth: "Ngày sinh", phone: "Số điện thoại", address: "Địa chỉ",
};

const outcomeLabels = {
  SUCCESS: ["Thành công", "Success"],
  REJECTED: ["Bị từ chối", "Rejected"],
};

function AuditAction({ row, text }) {
  const { action, previousRole, requestedRole, source, outcome } = row;
  if (action !== "user.role_change" || !outcome) return actionLabel(action, text);

  const outcomeLabel = outcomeLabels[outcome];
  const details = [
    [text("Vai trò cũ", "Previous role"), text(roleLabels[previousRole] ?? previousRole ?? "—")],
    [text("Vai trò yêu cầu", "Requested role"), text(roleLabels[requestedRole] ?? requestedRole ?? "—")],
    [text("Nguồn", "Source"), source === "PORTAL_API" ? text("API Portal", "Portal API") : source || "—"],
    [text("Kết quả", "Outcome"), outcomeLabel ? text(...outcomeLabel) : outcome],
  ];

  return (
    <>
      {text("Đổi vai trò", "Role change")}
      <dl className="mt-2 space-y-1 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="flex flex-wrap gap-x-2">
            <dt className="font-medium">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export default function SystemAnalyticsPage() {
  const locale = useLocale();
  const text = useText();
  const state = useApiDataWithErrorToast(getAdminAnalytics, null);
  const { hash } = useLocation();
  const activity = useRef(null);
  const hasData = !!state.data;
  useEffect(() => {
    if (hasData && hash === "#admin-activity") activity.current?.scrollIntoView();
  }, [hasData, hash]);
  const pagination = usePagination(state.data?.logs ?? [], undefined);
  const columns = [
    {
      key: "time", title: text("Thời điểm"), layout: "primary",
      render: (row) => <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString(locale, { timeZone: vietnamTimeZone })}</time>,
    },
    {
      key: "actor", title: text("Người thực hiện"),
      render: (row) => <>
        {row.actor || row.actorEmail || row.actorId || text("Hệ thống")}
        {row.actor && row.actorEmail && <small className="block text-slate-500">{row.actorEmail}</small>}
      </>,
    },
    { key: "action", title: text("Thao tác"), render: (row) => <AuditAction row={row} text={text} /> },
    {
      key: "target", title: text("Tài khoản đích"),
      render: (row) => <>
        {row.targetAccountName || row.targetAccountEmail || row.targetAccountId || "—"}
        {row.targetAccountName && row.targetAccountEmail && <small className="block text-slate-500">{row.targetAccountEmail}</small>}
      </>,
    },
    {
      key: "changes", title: text("Trường đã đổi"),
      render: (row) => row.changedFields?.map((field) => fieldLabels[field] || field).join(", ") || "—",
    },
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <AdminPageHeader title="System Analytics">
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
        <>
          <dl className="admin-summary">
            {state.data.roles.map((role) => (
              <div key={role.name}>
                <dt>{text(roleLabels[role.name] || role.name)}</dt><dd>{role.value}</dd>
              </div>
            ))}
          </dl>
          <section ref={activity} id="admin-activity" className="panel overflow-hidden" aria-labelledby="activity-heading">
            <div className="admin-table-toolbar flex flex-wrap items-center justify-between gap-3 p-6">
              <h2 id="activity-heading" className="font-bold">{text("Hoạt động quản trị gần đây")}</h2>
              <button className="btn-secondary" disabled={state.loading} onClick={state.refresh}>{text("Làm mới")}</button>
            </div>
            <RecordTable label={text("Hoạt động quản trị gần đây")} columns={columns} rows={pagination.items}
              emptyMessage={text("Chưa có hoạt động.")} />
            <Pagination pagination={pagination} />
          </section>
        </>
      )}
    </div>
  );
}
