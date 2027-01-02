import { createContext, useContext, useEffect, useReducer } from "react";
import { Check, Circle, RefreshCw } from "lucide-react";
import { refreshOnFocus } from "../workspace/refreshOnFocus";
import { watchVisibleData } from "../../../shared/hooks/watchVisibleData";
import InstructorLink from "../workspace/InstructorLink";
import { dueSoon, gradeExplanation } from "./gradeSummary";
import { scoreLabel } from "../workspace/assessmentPolicy";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import { ProgressBackLink } from "./StudentProgressLinks";
import { PageHeader } from "../workspace/PageHeader";
import { StudentIdentity } from "../classrooms/StudentIdentity";
import { reportDate, useReportDeadline } from "./reportTime";
import "./StudentProgress.css";

const practiceLabels = {
  NOT_STARTED: ["Chưa làm", "Not started"],
  STARTED: ["Đã bắt đầu", "Started"],
  ATTEMPTED: ["Đã thử – chưa đạt", "Attempted – incomplete"],
  TIMED_OUT: ["Hết giờ", "Timed out"],
  ABANDONED: ["Bỏ dở", "Abandoned"],
  GRADED: ["Đã chấm", "Graded"],
  INCOMPLETE: ["Chưa hoàn thành", "Incomplete"],
  COMPLETED: ["Đã hoàn thành", "Completed"],
};

export function PracticeOutcome({ item }) {
  const text = useText();
  if (!item) return "—";
  const label = practiceLabels[item.status];
  const done = item.status === "COMPLETED" || Boolean(item.completedAt);
  return <div>
    <span className={`record-badge ${done ? "record-badge-active" : "record-badge-pending"}`}>
      {label ? text(...label) : text(done ? "Đã hoàn thành" : "Chưa hoàn thành")}
    </span>
    {item.stages?.length > 1 && <div className="mt-1 text-xs text-portal-muted tabular-nums">
      {item.stages.filter(stage => stage.passed).length}/{item.stages.length} {text("chặng", "stages")}
    </div>}
  </div>;
}

export function PracticeScore({ item, canceled, makeup = false }) {
  const locale = useLocale();
  const text = useText();
  if (!item) return "—";
  const stages = item.stages ?? [];
  const singleStage = stages.length === 1 ? stages[0] : null;
  return <div className="tabular-nums">
    <strong>{scoreLabel(canceled ? 0 : item.score, locale)}</strong>
    {singleStage && (makeup || singleStage.stage !== 1) &&
      <span className="block text-xs text-portal-muted">{text("Chặng", "Stage")} {singleStage.stage}</span>}
    {!canceled && stages.length > 1 && <ul className="progress-stage-scores">
      {stages.map(stage => <li key={stage.stage}>
        {stage.passed ? <Check size={14} aria-hidden="true" /> : <Circle size={11} aria-hidden="true" />}
        <span>{text("Chặng", "Stage")} {stage.stage}</span>
        <span className="pl-1.5 text-right">{scoreLabel(stage.score, locale)}</span>
        <span className="sr-only">{stage.passed ? text("Đã qua", "Passed") : text("Chưa qua", "Not passed")}</span>
      </li>)}
    </ul>}
  </div>;
}

export function PracticeProgress({ completed, assigned, showBar = false }) {
  const text = useText();
  if (!assigned || completed == null) return "—";
  return <>
    <span className="tabular-nums">{completed}/{assigned} {text("thuật toán", assigned === 1 ? "algorithm" : "algorithms")}</span>
    {showBar && <progress aria-label={text("Thuật toán đã hoàn thành", "Completed algorithms")}
      value={completed} max={assigned} />}
  </>;
}

export function DueDate({ record }) {
  const reportDeadline = useReportDeadline();
  const text = useText();
  const deadline = record.official ?? { dueAt: record.cutoff, preciseDeadline: record.preciseDeadline };
  if (deadline.dueAt) return <time dateTime={deadline.dueAt}>{reportDeadline(deadline)}</time>;
  return record.due ? <time dateTime={record.due}>{reportDate(record.due)}</time> : text("Chưa đặt hạn");
}

export function CreditedMakeup({ result, results, practice = false }) {
  const text = useText();
  const formatDeadline = useReportDeadline();
  if (!result?.creditedMakeupId) return null;
  // The submission may be valid while the winning quiz receipt is still disputed.
  if (!practice && (result.verifyingMakeupId || result.reason === "VERIFYING" || result.reason === "MAKEUP_PENDING")) return null;
  const source = results?.find(item => item.id === result.creditedMakeupId);
  const dueAt = result.creditedMakeupDueAt ?? source?.dueAt;
  return <span className="block text-xs text-portal-muted">
    {practice ? text("Giờ nộp từ đợt bù", "Submission time from makeup")
      : text("Tính điểm từ đợt bù", "Score from makeup")} #{result.creditedMakeupId.slice(-8)}
    {dueAt && <span className="block">{source?.preciseDeadline === false
      ? text("Hạn bù (UTC+7)", "Makeup deadline (UTC+7)")
      : text("Đợt bù kết thúc lúc (UTC+7)", "Makeup cutoff (UTC+7)")} {formatDeadline({ dueAt, preciseDeadline: source?.preciseDeadline })}</span>}
  </span>;
}

export function QuizScore({ record, points, maxPoints }) {
  const locale = useLocale();
  if (record?.needsRefresh || (!record?.canceled && record?.verifyingMakeupId)) return "—";
  const score = record?.canceled ? 0 : record && Object.hasOwn(record, "officialScore") ? record.officialScore
    : points != null && maxPoints > 0 ? 100 * points / maxPoints : null;
  const value = Number.isFinite(score) ? `${scoreLabel(score, locale)} / 100` : "—";
  return <span className="tabular-nums">{value}</span>;
}

export function RecordStatus({ record, quiz = false, compact = false }) {
  const text = useText();
  if (record.needsRefresh) return <span role="status" className="text-portal-muted">
    {text("Chưa đồng bộ kết quả", "Results have not synced yet")}
  </span>;
  const reception = {
    EXPIRED: "Hết thời gian tiếp nhận",
    CLOSED: "Đã đóng",
    ARCHIVED: "Đã lưu trữ",
  }[record.reception];
  const done = record.completed ?? (quiz ? Boolean(record.statistics.submissions)
    : record.assignedItems > 0 && record.completedItems === record.assignedItems);
  const progress = done ? "Đã hoàn thành" : "Chưa hoàn thành";
  const result = record.official ?? record;
  const blocked = record.reception === "OPEN" && !record.canceled && (!done || result.replacement) &&
    (result.canPlay === false || record.canPlay === false);
  // The gradebook needs a standalone reason, but this view already labels completion and closure.
  const overdue = !done && !record.canceled && record.timing === "OVERDUE";
  const repeated = !record.canceled && ((done && result.reason === "COMPLETED")
    || (record.reception === "CLOSED" && result.reason === "CLOSED") || (overdue && result.reason === "NOT_STARTED"));
  const explanation = record.canceled && (!result.reason || result.reason === "CANCELED")
    ? "" : gradeExplanation(repeated ? { ...result, reason: null } : result, record.canceled, text);
  const reviewing = result.verifyingMakeupId || ["VERIFYING", "CONFIRMED"].includes(result.incidentStatus);
  return <div className="space-y-1">
    <div className="flex flex-wrap items-center gap-2">
      {record.canceled
        ? <span className="record-badge record-badge-inactive">{text("Đã hủy", "Canceled")}</span>
        : <span className={`record-badge ${done ? "record-badge-active" : "record-badge-pending"}`}>{text(progress)}</span>}
      {record.work?.parentId && <span className="instructor-badge">{text("Bù cho bài", "Makeup for")} #{record.work.parentId.slice(-8)}</span>}
      {overdue && <span className="progress-overdue">
        {result.reason === "NOT_STARTED" ? text("Quá hạn chưa làm", "Not started by deadline") : text("Quá hạn")}
      </span>}
      {blocked && <span className="instructor-badge">{text("Chưa thể làm bài", "Currently unavailable")}</span>}
      {!record.canceled && !blocked && result.replacement && <span className="instructor-badge">
        {text("Còn lượt thay thế", "Replacement available")}
      </span>}
      {dueSoon(record) && <span className="instructor-badge instructor-badge-draft">{text("Sắp đến hạn")}</span>}
    </div>
    {explanation && <div className={reviewing ? "record-badge progress-review" : "text-xs text-portal-muted wrap-anywhere whitespace-pre-line"}>{explanation}</div>}
    {reception && !record.canceled && !(compact && record.timing === "OVERDUE") && <div className="text-xs text-portal-muted">{text(reception)}</div>}
  </div>;
}

export function RefreshReport({ refresh, deadlineChanged, resultChanged }) {
  const text = useText();
  return <div role="status" className="flex items-center gap-3 p-4 text-sm">
    {deadlineChanged
      ? text("Hạn nộp vừa thay đổi. Hãy tải lại kết quả.", "The deadline changed. Refresh to load the current results.")
      : resultChanged
        ? text("Kết quả vừa thay đổi. Hãy tải lại để xem dữ liệu mới nhất.", "Results changed. Refresh to see the latest data.")
        : text("Danh sách lớp vừa thay đổi. Hãy tải lại kết quả.", "Class membership changed. Refresh to load the current results.")}
    <button className="btn-row-action btn-row-action-icon progress-icon" type="button" onClick={refresh}
      aria-label={text("Tải lại", "Refresh")} data-tip={text("Tải lại", "Refresh")}>
      <RefreshCw aria-hidden="true" />
    </button>
  </div>;
}

const InsideReport = createContext(false);

export function ReportLoad({ request, children, poll = false }) {
  const text = useText();
  const { refresh, loading } = request;
  const nested = useContext(InsideReport);
  const [revision, nextRevision] = useReducer(value => value + 1, 0);
  useEffect(() => {
    if (nested) return;
    // A selected delivery has its own paged data. Refresh it even if the class and filter are unchanged.
    if (poll) return watchVisibleData(refresh, { poll: true, paused: loading });
    // Reload details once, after their parent succeeds, even when React batches a fast response.
    return refreshOnFocus(() => {
      refresh();
      nextRevision();
    });
  }, [nested, refresh, poll, loading]);
  if (request.error && !request.loading) return <div className="panel flex flex-wrap items-center gap-3 p-5" role="alert">
    <span>{text(request.error)}</span>
    <button className="btn-secondary" type="button" onClick={request.refresh}>{text("Thử lại")}</button>
  </div>;
  if (!request.data || (loading && (!poll || request.error))) return <p role="status" className="panel p-5">{text("Đang tải kết quả…")}</p>;
  if (request.data.needsRefresh) return <RefreshReport refresh={refresh} deadlineChanged={request.data.deadlineChanged}
    resultChanged={request.data.resultChanged} />;
  return <InsideReport.Provider key={revision} value={true}>{children(request.data)}</InsideReport.Provider>;
}

export function StudentReportHeader({ classId, className, title, children }) {
  const text = useText();
  return <>
    <div className="mb-3 flex items-center gap-3">
      <ProgressBackLink />
      {className && <InstructorLink className="instructor-touch-link flex min-w-0 items-center text-sm font-semibold text-portal-purple-strong wrap-anywhere"
        to={`/instructor/classes/${classId}?tab=students`}>{text("Lớp")} {className}</InstructorLink>}
    </div>
    <PageHeader title={title}>{children}</PageHeader>
  </>;
}

export function StudentReportCard({ student, context, children }) {
  return <div className="panel mb-5">
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-5">
      <div className="min-w-0 wrap-anywhere"><StudentIdentity name={student.name} email={student.email} /></div>
      {context && <p className="min-w-0 wrap-anywhere text-xs text-portal-muted">{context}</p>}
    </div>
    <div className="border-t border-slate-200 px-4 py-4 text-sm sm:px-5">{children}</div>
  </div>;
}
