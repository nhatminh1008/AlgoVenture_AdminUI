import { useCallback, useState } from "react";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { useClassrooms } from "../workspace/useClassrooms";
import { getPracticeStatistics } from "./progressService";
import { ReportLoad } from "./ProgressReporting";

export function Duration({ seconds, compact = false }) {
  const locale = useLocale();
  const text = useText();
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  if (compact) {
    const total = Math.round(seconds);
    const parts = [Math.floor(total / 60) % 60, total % 60];
    if (total >= 3600) parts.unshift(Math.floor(total / 3600));
    return <span className="tabular-nums">{parts.map(part => String(part).padStart(2, "0")).join(":")}</span>;
  }
  const hundredths = Math.round(seconds * 100);
  const hours = Math.floor(hundredths / 360000);
  const minutes = Math.floor(hundredths / 6000) % 60;
  const rest = (hundredths % 6000) / 100;
  return <span className="tabular-nums">{[
    hours && `${hours} ${text("giờ", "h")}`,
    minutes && `${minutes} ${text("phút", "min")}`,
    (rest || !hundredths) && `${rest.toLocaleString(locale)} ${text("giây", "s")}`,
  ].filter(Boolean).join(" ")}</span>;
}

export function DurationSummary({ data }) {
  const text = useText();
  const count = data.timedAttempts ?? data.timedSubmissions;
  const total = data.attempts ?? data.submissions;
  if (!total) return null;
  return <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
    <span>{text("Có dữ liệu thời gian", "Timed attempts")} <strong>{count}/{total}</strong></span>
    <span>{text("Tổng thời gian", "Total time")} <strong><Duration seconds={count ? data.totalDurationSeconds : null} /></strong></span>
    <span>{text("Trung bình mỗi lượt", "Average per attempt")} <strong><Duration seconds={count ? data.averageDurationSeconds : null} /></strong></span>
  </div>;
}

export default function PracticeStatistics({ book, workId }) {
  const text = useText();
  const [open, setOpen] = useState(false);
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-semibold">{text("Thống kê lượt chơi của đợt này", "Attempts for this delivery")}</summary>
    {open && <PracticeData book={book} workId={workId} />}
  </details>;
}

function PracticeData({ book, workId }) {
  // Refresh the open panel together with the gradebook. Do not use the filtered student page as a sample.
  const request = useApiDataWithErrorToast(useCallback(() =>
    getPracticeStatistics(book.classId, workId), [book, workId]), null);
  return <ReportLoad request={request}>{data => <PracticeStatisticsTable data={data} />}</ReportLoad>;
}

export function PracticeStatisticsTable({ data }) {
  const { lessonName } = useClassrooms();
  const text = useText();
  const columns = [
    { key: "lesson", title: text("Thuật toán", "Algorithm"), layout: "primary", render: row =>
      <><strong>{lessonName(row.lessonId)}</strong> <span className="block text-xs text-portal-muted">{text("Chặng", "Stage")} {row.stage}</span></> },
    { key: "attempts", title: text("Lượt chơi", "Attempts"), render: row => row.attempts },
    { key: "timed", title: text("Lượt có thời gian", "Timed attempts"), render: row => row.timedAttempts },
    { key: "time", title: text("Tổng thời gian", "Total time"), render: row =>
      <Duration seconds={row.timedAttempts ? row.totalDurationSeconds : null} /> },
    { key: "average", title: text("Trung bình mỗi lượt", "Average per attempt"), render: row =>
      <Duration seconds={row.timedAttempts ? row.averageDurationSeconds : null} /> },
    { key: "errors", title: text("Lỗi đã xác nhận", "Verified errors"), render: row => row.verifiedErrors ?? "—" },
    { key: "timeouts", title: text("Lượt hết giờ", "Timeouts"), render: row => row.timedOutAttempts },
  ];
  return <div className="mt-3 space-y-3">
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[
        [text("Lượt chơi", "Attempts"), data.attempts],
        [text("Lỗi đã xác nhận", "Verified errors"), data.verifiedErrors],
        [text("Lượt hết giờ", "Timeouts"), data.timedOutAttempts],
        [text("Nộp do đổi thiết bị", "Device change submissions"), data.deviceChanges],
      ].map(([title, value]) => <div className="rounded-lg border border-portal-line px-3 py-2" key={title}>
        <dt className="text-xs text-portal-muted">{title}</dt>
        <dd className="mt-1 font-semibold tabular-nums">{value ?? "—"}</dd>
      </div>)}
    </dl>
    <DurationSummary data={data} />
    {data.timedAttempts > 0 && <p className="text-xs text-portal-muted">
      {text("Thống kê không tính thời gian bảo trì đã được hệ thống xác nhận.", "Durations exclude confirmed maintenance intervals.")}
    </p>}
    <RecordTable label={text("Thống kê theo chặng", "Stage statistics")} columns={columns}
      rows={data.lessons.map(item => ({ ...item, id: `${item.lessonId}-${item.stage}` }))}
      emptyMessage={text("Chưa có lượt chơi.", "No attempts yet.")} />
  </div>;
}
