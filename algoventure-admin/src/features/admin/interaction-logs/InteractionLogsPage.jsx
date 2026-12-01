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
  const [filter, setFilter] = useState("");
  const [input, setInput] = useState("");
  const load = useCallback(() => {
    const params = new URLSearchParams({ page: String(page) });
    if (filter) params.set("playerCode", filter);
    return api("/admin/interaction-logs?" + params.toString());
  }, [page, filter]);
  const state = useApiData(load, null);
  const codeLabel = text("Mã người chơi", "Player code");
  const title = text("Nhật ký tương tác", "Interaction logs");
  const columns = [
    { key: "day", title: text("Ngày nhận (UTC)", "Received day (UTC)"), layout: "primary", render: (row) => row.eventDay },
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

  function filterByCode(event) {
    event.preventDefault();
    setPage(0);
    setFilter(input.trim().toLowerCase());
  }

  return (
    <div className="mx-auto max-w-6xl">
      <AdminPageHeader title={title} />
      <ApiFeedback state={state} />
      <section className="panel overflow-hidden" aria-label={title}>
        <form onSubmit={filterByCode} className="admin-table-toolbar flex flex-wrap items-end gap-3 p-6">
          <label className="field min-w-0 flex-1">
            <span>{codeLabel}</span>
            <input type="text" value={input} onChange={(event) => setInput(event.target.value)}
              pattern="[0-9a-fA-F]{64}" maxLength={64} autoComplete="off" spellCheck={false} />
          </label>
          <button type="submit" className="btn-secondary" disabled={state.loading}>{text("Lọc", "Filter")}</button>
          {filter && (
            <button type="button" className="btn-secondary" disabled={state.loading}
              onClick={() => { setInput(""); setFilter(""); setPage(0); }}>
              {text("Xóa bộ lọc", "Clear filter")}
            </button>
          )}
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
