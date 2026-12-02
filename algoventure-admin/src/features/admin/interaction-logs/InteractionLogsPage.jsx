import { useCallback, useState } from "react";
import { api } from "../../../api/apiClient";
import { useText } from "../../../preferences/preferencesContext";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiData } from "../../../shared/hooks/useApiData";
import { AdminPageHeader } from "../AdminPageHeader";

const eventLabels = {
  started: ["Bắt đầu", "Started"],
  stage: ["Bắt đầu chặng", "Stage started"],
  stage_completed: ["Hoàn thành chặng", "Stage completed"],
  move: ["Thao tác", "Move"],
  action: ["Thao tác", "Action"],
  pause: ["Tạm dừng", "Paused"],
  resume: ["Tiếp tục", "Resumed"],
  completed: ["Hoàn thành", "Completed"],
  abandoned: ["Rời lượt chơi", "Abandoned"],
  timed_out: ["Hết giờ", "Timed out"],
};

export default function InteractionLogsPage() {
  const text = useText();
  const [page, setPage] = useState(0);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [filter, setFilter] = useState({ fromDate: "", toDate: "" });
  const hasFilter = Boolean(filter.fromDate || filter.toDate);
  const invalidRange = fromDate && toDate && fromDate > toDate;
  const load = useCallback(() => {
    const params = new URLSearchParams({ page: String(page) });
    if (filter.fromDate) params.set("fromDate", filter.fromDate);
    if (filter.toDate) params.set("toDate", filter.toDate);
    return api("/admin/interaction-logs?" + params.toString());
  }, [page, filter]);
  const state = useApiData(load, null);
  const codeLabel = text("Mã người chơi", "Player code");
  const title = text("Nhật ký tương tác", "Interaction logs");
  const columns = [
    { key: "day", title: text("Ngày nhận (UTC+7)", "Received day (UTC+7)"), layout: "primary", render: (row) => row.eventDay },
    { key: "player", title: codeLabel, render: (row) => <code className="break-all text-xs">{row.playerCode}</code> },
    { key: "lesson", title: text("Bài học", "Lesson"), render: (row) => row.lessonId },
    { key: "kind", title: text("Sự kiện", "Event"), render: (row) => (Object.hasOwn(eventLabels, row.eventKind) ? text(...eventLabels[row.eventKind]) : row.eventKind) },
    { key: "sequence", title: text("Bước", "Step"), render: (row) => row.sequenceNo },
    {
      key: "correct", title: text("Kết quả", "Result"),
      render: (row) => {
        if (row.correct === true) return text("Đúng", "Correct");
        if (row.correct === false) return text("Sai", "Incorrect");
        return "—";
      },
    },
  ];

  function filterByDate(event) {
    event.preventDefault();
    if (invalidRange) return;
    setPage(0);
    setFilter({ fromDate, toDate });
  }

  function clearFilter() {
    setFromDate("");
    setToDate("");
    setFilter({ fromDate: "", toDate: "" });
    setPage(0);
  }

  return (
    <div className="mx-auto max-w-6xl">
      <AdminPageHeader title={title} />
      <ApiFeedback state={state} />
      <section className="panel overflow-hidden" aria-label={title}>
        <form onSubmit={filterByDate} className="admin-table-toolbar flex flex-wrap items-end gap-3 p-6">
          <label className="w-full min-w-0 sm:w-48">
            <span className="field-label">{text("Từ ngày (UTC+7)", "From date (UTC+7)")}</span>
            <input className="field block" type="date" value={fromDate}
              onChange={(event) => setFromDate(event.target.value)} />
          </label>
          <label className="w-full min-w-0 sm:w-48">
            <span className="field-label">{text("Đến ngày (UTC+7)", "To date (UTC+7)")}</span>
            <input className="field block" type="date" value={toDate}
              onChange={(event) => setToDate(event.target.value)}
              aria-invalid={invalidRange || undefined} aria-describedby={invalidRange ? "interaction-date-error" : undefined} />
          </label>
          <button type="submit" className="btn-secondary" disabled={state.loading || invalidRange}>
            {text("Lọc", "Filter")}
          </button>
          {(hasFilter || fromDate || toDate) && (
            <button type="button" className="btn-secondary" onClick={clearFilter}>
              {text("Xóa bộ lọc", "Clear filter")}
            </button>
          )}
          {invalidRange && <p id="interaction-date-error" role="alert" className="w-full text-sm text-portal-danger-ink">
            {text("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.", "The start date must be on or before the end date.")}
          </p>}
        </form>
        {!state.loading && !state.error && state.data && (
          <>
            <RecordTable label={title} columns={columns} rows={state.data.events}
              emptyMessage={text("Chưa có nhật ký tương tác.", "No interaction logs found.")} />
            {(page > 0 || state.data.hasNext) && (
              <nav aria-label={text("Phân trang", "Pagination")} className="pagination-controls flex flex-wrap items-center justify-end gap-3 p-3 text-sm">
                <button type="button" className="btn-secondary" disabled={state.loading || page === 0}
                  onClick={() => setPage(page - 1)}>{text("Trước", "Previous")}</button>
                <span aria-live="polite">{text("Trang", "Page")} {page + 1}</span>
                <button type="button" className="btn-secondary" disabled={state.loading || !state.data.hasNext}
                  onClick={() => setPage(page + 1)}>{text("Sau", "Next")}</button>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
