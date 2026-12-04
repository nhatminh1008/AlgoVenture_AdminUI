import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiData } from "../../../shared/hooks/useApiData";
import { vietnamTimeZone } from "../../../shared/timeZone";
import { actionLabel, actionLabels, roleLabels } from "../recordLabels.js";
import { getAdminLog, interactionEventLabels } from "./adminAnalyticsService";

const tabs = [
  ["activity", "Hoạt động", "Activity"],
  ["interaction", "Tương tác học tập", "Learning interactions"],
];
const emptyFilter = { query: "", kind: "", fromDate: "", toDate: "" };
const fieldLabels = {
  name: "Họ tên", email: "Email", username: "Tên đăng nhập", role: "Vai trò", status: "Trạng thái",
  dateOfBirth: "Ngày sinh", phone: "Số điện thoại", address: "Địa chỉ",
};
const outcomeLabels = {
  SUCCESS: ["Thành công", "Success"],
  REJECTED: ["Bị từ chối", "Rejected"],
};

function AuditAction({ row, text }) {
  const target = row.targetAccountName || row.targetAccountEmail || row.targetAccountId;
  const targetDetail = row.targetAccountName && row.targetAccountEmail
    ? `${row.targetAccountName} · ${row.targetAccountEmail}`
    : target;
  const details = [];
  if (targetDetail) details.push([text("Tài khoản đích"), targetDetail]);
  if (row.changedFields?.length) {
    details.push([text("Trường đã đổi"), row.changedFields.map((field) => text(fieldLabels[field] || field)).join(", ")]);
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
              <dt className="font-medium">{label}</dt><dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    )}
  </>;
}

function logColumns(interaction, locale, text) {
  if (interaction) return [
    { key: "day", title: text("Ngày nhận (UTC+7)", "Received day (UTC+7)"), layout: "primary", render: (row) => row.eventDay },
    { key: "player", title: text("Mã người chơi", "Player code"), render: (row) => <code className="break-all text-xs">{row.playerCode}</code> },
    { key: "lesson", title: text("Bài học", "Lesson"), render: (row) => text(row.lessonName || row.lessonId) },
    { key: "event", title: text("Sự kiện", "Event"), render: (row) => (
      <>
        {Object.hasOwn(interactionEventLabels, row.eventKind) ? text(...interactionEventLabels[row.eventKind]) : row.eventKind}
        <small className="block text-portal-muted">
          {text("Bước", "Step")} {row.sequenceNo}
          {row.correct != null && ` · ${row.correct ? text("Đúng", "Correct") : text("Sai", "Incorrect")}`}
        </small>
      </>
    ) },
  ];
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

function LogFilters({ interaction, applied, onApply, loading }) {
  const text = useText();
  const locale = useLocale();
  const queryInput = useRef(null);
  const [draft, setDraft] = useState(applied);
  const labels = interaction ? interactionEventLabels : actionLabels;
  const options = Object.entries(labels).map(([code, label]) => [code, text(...label)])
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
          placeholder={interaction ? text("Mã người chơi, bài học hoặc sự kiện", "Player code, lesson, or event")
            : text("Tên, email hoặc thao tác", "Name, email, or action")} onChange={change} />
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

export default function AnalyticsLogs({ view, onViewChange, analyticsReady }) {
  const text = useText();
  const locale = useLocale();
  const { hash } = useLocation();
  const section = useRef(null);
  const [filters, setFilters] = useState({ activity: emptyFilter, interaction: emptyFilter });
  const [position, setPosition] = useState({ view, page: 0 });
  const page = position.view === view ? position.page : 0;
  const { query, kind, fromDate, toDate } = filters[view];
  const load = useCallback(() => getAdminLog(view, page, { query, kind, fromDate, toDate }), [view, page, query, kind, fromDate, toDate]);
  const state = useApiData(load, null);
  const interaction = view === "interaction";
  const title = interaction ? text("Tương tác học tập", "Learning interactions") : text("Hoạt động", "Activity");
  const setPage = (next) => setPosition({ view, page: next });

  useEffect(() => {
    if (hash === "#admin-activity") section.current?.scrollIntoView();
  }, [hash, analyticsReady]);

  function apply(next) {
    const other = interaction ? "activity" : "interaction";
    setFilters((current) => ({
      [view]: next,
      [other]: { ...current[other], fromDate: next.fromDate, toDate: next.toDate },
    }));
    setPage(0);
  }

  return (
    <section ref={section} id="admin-activity" className="panel overflow-hidden" aria-label={text("Nhật ký", "Logs")}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-portal-line px-5 py-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label={text("Loại nhật ký", "Log type")}>
          {tabs.map(([value, vi, en]) => (
            <button key={value} type="button" className="analytics-log-tab btn-secondary"
              aria-controls="analytics-log-results" aria-pressed={view === value} onClick={() => {
                if (view !== value) {
                  setPosition({ view: value, page: 0 });
                  onViewChange(value);
                }
              }}>{text(vi, en)}</button>
          ))}
        </div>
        <button type="button" className="btn-secondary" disabled={state.loading} onClick={state.refresh}>{text("Làm mới")}</button>
      </div>
      <LogFilters key={view} interaction={interaction} applied={filters[view]} onApply={apply} loading={state.loading} />
      <div id="analytics-log-results">
        {(state.loading || state.error) && <div className="px-5"><ApiFeedback state={state} /></div>}
        {!state.loading && !state.error && state.data && <>
          <RecordTable label={title} columns={logColumns(interaction, locale, text)} rows={state.data.events}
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
