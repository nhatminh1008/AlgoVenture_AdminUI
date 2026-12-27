import { useCallback, useState } from "react";
import { useText } from "../../../preferences/preferencesContext";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiData } from "../../../shared/hooks/useApiData";
import { getInteractionLog } from "./adminAnalyticsService";

export default function InteractionLogs() {
  const text = useText();
  const [page, setPage] = useState(0);
  const load = useCallback(() => getInteractionLog(page), [page]);
  const state = useApiData(load, null);
  const title = text("Tương tác trong game", "Game interactions");
  const names = {
    started: text("Bắt đầu", "Started"), completed: text("Hoàn thành", "Completed"),
    move: text("Di chuyển", "Move"), action: text("Thao tác", "Action"),
    pause: text("Tạm dừng", "Paused"), resume: text("Tiếp tục", "Resumed"),
    timed_out: text("Hết giờ", "Timed out"), abandoned: text("Bỏ dở", "Abandoned"),
    stage: text("Chặng", "Stage"), stage_completed: text("Hoàn thành chặng", "Stage completed"),
  };
  const columns = [
    { key: "day", title: text("Ngày", "Date"), render: (row) => row.eventDay },
    { key: "player", title: text("Mã người chơi", "Player code"), render: (row) => <code title={row.playerCode}>{row.playerCode.slice(0, 12)}…</code> },
    { key: "lesson", title: text("Bài học"), layout: "primary", render: (row) => text(row.lessonName || row.lessonId) },
    { key: "sequence", title: text("Thứ tự", "Sequence"), render: (row) => row.sequenceNo },
    { key: "kind", title: text("Thao tác"), render: (row) => names[row.eventKind] ?? row.eventKind },
    { key: "correct", title: text("Kết quả", "Result"), render: (row) => row.correct == null ? "—" : row.correct ? text("Đúng", "Correct") : text("Sai", "Incorrect") },
  ];
  return <section className="panel overflow-hidden">
    <div className="flex items-center justify-between gap-3 p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <button type="button" className="btn-secondary" disabled={state.loading} onClick={state.refresh}>{text("Làm mới")}</button>
    </div>
    <ApiFeedback state={state} />
    {state.data && !state.error && <RecordTable label={title} columns={columns} rows={state.data.events}
      emptyMessage={text("Chưa có tương tác.", "No interactions yet.")} />}
    <nav className="pagination-controls flex items-center justify-end gap-3 p-3 text-sm" aria-label={text("Phân trang", "Pagination")}>
      <button type="button" className="btn-secondary" disabled={state.loading || page === 0} onClick={() => setPage(page - 1)}>{text("Trước", "Previous")}</button>
      <span aria-live="polite">{text("Trang", "Page")} {page + 1}</span>
      <button type="button" className="btn-secondary" disabled={state.loading || !state.data?.hasNext} onClick={() => setPage(page + 1)}>{text("Sau", "Next")}</button>
    </nav>
  </section>;
}
