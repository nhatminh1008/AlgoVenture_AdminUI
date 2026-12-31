import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiData } from "../../../shared/hooks/useApiData";
import { vietnamTimeZone } from "../../../shared/timeZone";
import { actionLabel, actionLabels, roleLabels } from "../recordLabels.js";
import { saveBlob } from "../../../api/apiClient";
import { useActionToast } from "../../../shared/components/useActionToast";
import { featureTitles } from "../feature-flags/featureLabels";
import { maintenanceLocalTime } from "../settings/maintenanceSettings";
import { assessmentAuditDetails, classroomAuditDetails } from "./classroomAudit";
import { incidentStatuses } from "../../instructor/workspace/recoveryPolicy";
import { exportAuditLog, getAdminAuditLog } from "./adminAnalyticsService";

const emptyFilter = { query: "", kind: "", fromDate: "", toDate: "" };
const fieldLabels = {
  name: "Họ tên", email: "Email", username: "Tên đăng nhập", role: "Vai trò", status: "Trạng thái",
  dateOfBirth: "Ngày sinh", phone: "Số điện thoại", address: "Địa chỉ",
};
const outcomeLabels = {
  SUCCESS: ["Thành công", "Success"],
  REJECTED: ["Bị từ chối", "Rejected"],
};

function describeChange(field, text) {
  const [key, ...parts] = field.split("=");
  const value = parts.join("=");
  const titles = {
    enabled: text("Trạng thái"), status: text("Trạng thái"), timeLimit: text("Thời gian chung (giây)", "Default time (seconds)"),
    hintsAllowed: text("Gợi ý từng bước", "Step hints"), sortOrder: text("Chiều sắp xếp", "Sort order"),
    prerequisites: text("Bài tiên quyết", "Prerequisites"), timeLimitsByDifficulty: text("Thời gian riêng", "Time overrides"),
    difficulty: text("Độ khó", "Difficulty"),
    maintenanceEstimatedEndAt: text("Dự kiến mở lại (UTC+7)", "Estimated return (UTC+7)"),
    sceneVersion: text("Phiên bản màn chơi", "Scene version"),
    compatibleWithPrevious: text("Tương thích với lượt cũ", "Compatible with earlier attempts"),
    scope: text("Phạm vi", "Scope"),
    startsAt: text("Bắt đầu (UTC+7)", "Starts (UTC+7)"),
    endsAt: text("Kết thúc (UTC+7)", "Ends (UTC+7)"),
  };
  const display = titles[key] ?? text(fieldLabels[key] || key);
  if (!value) return display;
  const names = {
    true: key === "compatibleWithPrevious" ? text("Có", "Yes") : text("Bật", "On"),
    false: key === "compatibleWithPrevious" ? text("Không", "No") : text("Tắt", "Off"),
    Publish: text("Hoạt động", "Available"), Unpublished: text("Đang bảo trì", "Under maintenance"),
    platform: text("Toàn nền tảng", "Entire platform"), none: text("Chưa xác định", "Not specified"),
  };
  return display + " · " + value.split(">").map(item => {
    if (Object.hasOwn(names, item)) return names[item];
    if (["startsAt", "endsAt", "maintenanceEstimatedEndAt"].includes(key)) return maintenanceLocalTime(item).replace("T", " ") || item;
    return item;
  }).join(" → ");
}

function AuditAction({ row, text }) {
  const target = row.targetAccountName || row.targetAccountEmail || row.targetAccountId;
  const targetDetail = row.targetAccountName && row.targetAccountEmail
    ? `${row.targetAccountName} · ${row.targetAccountEmail}`
    : target;
  const details = [];
  if (targetDetail) details.push([text("Tài khoản đích"), targetDetail]);
  const membership = classroomAuditDetails(row);
  const assessment = assessmentAuditDetails(row);
  if (membership) {
    if (membership.classId) details.push([text("Mã lớp", "Class ID"), membership.classId]);
    if (membership.reason) details.push([text("Lý do loại khỏi lớp", "Reason for removal"), membership.reason]);
  } else if (assessment) {
    if (assessment.workId) details.push([text("Mã đợt", "Assessment ID"), assessment.workId]);
    if (assessment.parentId) details.push([text("Mã bài gốc", "Original assessment ID"), assessment.parentId]);
    if (assessment.userId) details.push([text("Mã tài khoản sinh viên", "Student account ID"), assessment.userId]);
    if (assessment.count) details.push([text("Số người nhận", "Recipients"), assessment.count]);
    if (assessment.status) details.push([text("Trạng thái"), Object.hasOwn(incidentStatuses, assessment.status)
      ? text(...incidentStatuses[assessment.status]) : assessment.status]);
    if (assessment.reason) details.push([text("Lý do", "Reason"), assessment.reason]);
  } else {
    const id = row.changedFields?.find((field) => field.startsWith("id="))?.slice(3);
    if (id && row.action !== "maintenance.schedule") {
      const title = row.action === "feature.configure" && Object.hasOwn(featureTitles, id) ? text(...featureTitles[id]) : id;
      details.push([text("Mục cấu hình", "Configured item"), title]);
    }
    const changes = row.changedFields?.filter((field) => !field.startsWith("id="));
    if (changes?.length) details.push([row.action === "maintenance.schedule" ? text("Lịch bảo trì", "Maintenance window") : text("Trường đã đổi"),
      changes.map((field) => describeChange(field, text)).join(", ")]);
  }
  if (row.action === "user.role_change" && row.outcome) {
    details.push(
      [text("Vai trò cũ", "Previous role"), text(roleLabels[row.previousRole] ?? row.previousRole ?? "—")],
      [text("Vai trò yêu cầu", "Requested role"), text(roleLabels[row.requestedRole] ?? row.requestedRole ?? "—")],
      [text("Nguồn", "Source"), row.source === "PORTAL_API" ? text("API Portal", "Portal API") : row.source || "—"],
      [text("Kết quả", "Outcome"), Object.hasOwn(outcomeLabels, row.outcome) ? text(...outcomeLabels[row.outcome]) : row.outcome],
    );
  }
  return <>
    {actionLabel(row.action, text)}
    {details.length > 0 && (
      <details className="mt-1 text-sm">
        <summary className="w-fit cursor-pointer font-medium text-portal-purple-strong">{text("Xem chi tiết", "View details")}</summary>
        <dl className="mt-1 space-y-1">
          {details.map(([label, value]) => (
            <div key={label} className="flex flex-wrap gap-x-2">
              <dt className="font-medium">{label}</dt><dd className="min-w-0 whitespace-pre-wrap wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    )}
  </>;
}

function logColumns(locale, text) {
  return [
    {
      key: "time", title: text("Thời điểm (UTC+7)", "Time (UTC+7)"), layout: "primary",
      render: (row) => <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString(locale, { timeZone: vietnamTimeZone })}</time>,
    },
    {
      key: "actor", title: text("Người thực hiện"),
      render: (row) => <>
        {row.actor || row.actorEmail || row.actorId || text("Hệ thống")}
        {row.actor && row.actorEmail && <small className="block text-portal-muted">{row.actorEmail}</small>}
      </>,
    },
    { key: "action", title: text("Thao tác"), render: (row) => <AuditAction row={row} text={text} /> },
  ];
}

function LogFilters({ applied, onApply, loading, eventKinds }) {
  const text = useText();
  const locale = useLocale();
  const queryInput = useRef(null);
  const [draft, setDraft] = useState(applied);
  const options = (eventKinds ?? Object.keys(actionLabels)).map((code) => [code, actionLabel(code, text)])
    .sort((a, b) => a[1].localeCompare(b[1], locale));
  const dateError = draft.fromDate && draft.toDate && draft.fromDate > draft.toDate;
  const hasFilter = Object.values(draft).some(Boolean) || Object.values(applied).some(Boolean);

  function change(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
  }

  return (
    <form className="admin-table-toolbar grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]"
      aria-label={text("Tìm kiếm và lọc nhật ký", "Search and filter logs")} onSubmit={(event) => {
        event.preventDefault();
        if (!dateError) onApply({ ...draft, query: draft.query.trim() });
      }}>
      <label className="min-w-0">
        <span className="field-label">{text("Tìm kiếm", "Search")}</span>
        <input ref={queryInput} type="search" name="query" className="field" maxLength={120} value={draft.query}
          placeholder={text("Tên, email hoặc thao tác", "Name, email, or action")} onChange={change} />
      </label>
      <label className="min-w-0">
        <span className="field-label">{text("Loại sự kiện", "Event type")}</span>
        <select name="kind" className="field" value={draft.kind} onChange={change}>
          <option value="">{text("Tất cả sự kiện", "All events")}</option>
          {options.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <label className="min-w-0">
        <span className="field-label">{text("Từ ngày (UTC+7)", "From date (UTC+7)")}</span>
        <input type="date" name="fromDate" className="field" value={draft.fromDate} onChange={change} />
      </label>
      <label className="min-w-0">
        <span className="field-label">{text("Đến ngày (UTC+7)", "To date (UTC+7)")}</span>
        <input type="date" name="toDate" className="field" value={draft.toDate} onChange={change}
          aria-invalid={dateError || undefined} aria-describedby={dateError ? "analytics-log-date-error" : undefined} />
      </label>
      {dateError && <p id="analytics-log-date-error" role="alert" className="text-sm text-portal-danger-ink sm:col-span-full">
        {text("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.", "The start date must be on or before the end date.")}
      </p>}
      <div className="flex flex-wrap gap-2 sm:col-span-full">
        <button type="submit" className="btn-primary" disabled={loading || dateError}>{text("Áp dụng", "Apply")}</button>
        <button type="button" className="btn-secondary" disabled={!hasFilter} onClick={() => {
          setDraft(emptyFilter);
          onApply(emptyFilter);
          queryInput.current?.focus();
        }}>{text("Xóa bộ lọc", "Clear filters")}</button>
      </div>
    </form>
  );
}

export default function AnalyticsLogs({ analyticsReady, eventKinds, refreshOverview }) {
  const text = useText();
  const locale = useLocale();
  const { hash } = useLocation();
  const section = useRef(null);
  const [filters, setFilters] = useState(emptyFilter);
  const [page, setPage] = useState(0);
  const { query, kind, fromDate, toDate } = filters;
  const load = useCallback(() => getAdminAuditLog(page, { query, kind, fromDate, toDate }), [page, query, kind, fromDate, toDate]);
  const state = useApiData(load, null);
  const title = text("Nhật ký quản trị", "Administration log");
  const toast = useActionToast();
  const [exporting, setExporting] = useState(false);
  async function downloadLog() {
    setExporting(true);
    try {
      const report = await exportAuditLog(filters);
      saveBlob(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }), "audit-log.json");
    } catch (failure) { toast(failure.message, true); }
    finally { setExporting(false); }
  }

  useEffect(() => {
    if (hash === "#admin-activity") section.current?.scrollIntoView();
  }, [hash, analyticsReady]);

  function apply(next) {
    setFilters(next);
    setPage(0);
  }

  return (
    <section ref={section} id="admin-activity" className="panel overflow-hidden" aria-labelledby="admin-activity-title">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-portal-line px-5 py-3">
        <h2 id="admin-activity-title" className="text-lg font-semibold">{title}</h2>
        <button type="button" className="btn-secondary ml-auto" disabled={exporting || state.loading || !state.data?.events.length}
          onClick={downloadLog}>{exporting ? text("Đang tải…", "Downloading…") : text("Xuất toàn bộ kết quả lọc (JSON)", "Export all filtered events (JSON)")}</button>
        <button type="button" className="btn-secondary" disabled={state.loading || exporting} onClick={() => { state.refresh(); refreshOverview(); }}>{text("Làm mới")}</button>
      </div>
      <LogFilters applied={filters} onApply={apply} loading={state.loading || exporting} eventKinds={eventKinds} />
      <div id="analytics-log-results">
        {(state.loading || state.error) && <div className="px-5"><ApiFeedback state={state} /></div>}
        {!state.loading && !state.error && state.data && <>
          <RecordTable label={title} columns={logColumns(locale, text)} rows={state.data.events}
            emptyMessage={text("Không tìm thấy sự kiện phù hợp.", "No matching events found.")} />
          {(page > 0 || state.data.hasNext) && (
            <nav aria-label={text("Phân trang", "Pagination")} className="pagination-controls flex flex-wrap items-center justify-end gap-3 p-3 text-sm">
              <button type="button" className="btn-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>{text("Trước", "Previous")}</button>
              <span aria-live="polite">{text("Trang", "Page")} {page + 1}</span>
              <button type="button" className="btn-secondary" disabled={!state.data.hasNext} onClick={() => setPage(page + 1)}>{text("Sau", "Next")}</button>
            </nav>
          )}
        </>}
      </div>
    </section>
  );
}
