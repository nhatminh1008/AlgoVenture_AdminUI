import { useCallback } from "react";
import { useParams } from "react-router-dom";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { useClassrooms } from "../workspace/useClassrooms";
import InstructorLink from "../workspace/InstructorLink";
import { ProgressAction } from "./StudentProgressLinks";
import { progressResultsPath } from "../workspace/useInstructorNavigation";
import { CreditedMakeup, DueDate, QuizScore, RecordStatus, ReportLoad, StudentReportCard, StudentReportHeader } from "./ProgressReporting";
import { reportTime } from "./reportTime";
import { Duration } from "./AttemptStatistics";
import { resultReason } from "./gradeSummary";
import { getStudentQuiz, studentProgressPath } from "./progressService";
import { useInstructorParams } from "../workspace/useInstructorParams";

const answerLabels = {
  CORRECT: ["Đúng", "record-badge-active"],
  INCORRECT: ["Sai", "record-badge-inactive"],
  BLANK: ["Bỏ trống", "record-badge-pending"],
  UNKNOWN: ["Không đủ dữ liệu", ""],
};

function AnswerOutcome({ outcome }) {
  const text = useText();
  const [label, badge] = answerLabels[outcome] ?? answerLabels.UNKNOWN;
  return <span className={`record-badge ${badge}`}>{text(label)}</span>;
}

export function AttemptScore({ quiz, attempt }) {
  const text = useText();
  if (quiz.canceled) return <>
    <QuizScore record={quiz} />
    <span className="block text-xs text-portal-muted wrap-anywhere">
      {text("Đã hủy", "Canceled")}{quiz.reason && quiz.reason !== "CANCELED" && ` (${quiz.reason})`}
    </span>
  </>;
  // The server reconciles this receipt's percentage. A different receipt may
  // supply the overall quiz grade. Only older payloads omit the percentage.
  return <QuizScore record={Object.hasOwn(attempt, "score") ? { officialScore: attempt.score } : undefined}
    points={attempt.earnedPoints} maxPoints={attempt.maxPoints} />;
}

export function QuizHistoryTable({ quiz, attempts, actionProps, compact = false }) {
  const text = useText();
  const columns = [
    { key: "submittedAt", title: text("Thời điểm nộp (UTC+7)"), layout: "primary", className: "tabular-nums",
      render: attempt => reportTime(attempt.submittedAt) },
    { key: "score", title: compact ? text("Điểm", "Score") : text("Điểm lượt", "Attempt score"),
      render: attempt => <AttemptScore quiz={quiz} attempt={attempt} /> },
    ...(compact ? [] : [{ key: "reason", title: text("Cách nộp", "Submission method"),
      render: attempt => resultReason(attempt.reason, text) }]),
    { key: "duration", title: compact ? text("Thời lượng", "Duration") : text("Thời gian làm bài", "Duration"),
      render: attempt => <Duration seconds={attempt.durationSeconds} compact={compact} /> },
    { key: "actions", title: text("Xem", "View"), layout: "actions", className: "progress-action-cell",
      render: attempt => <ProgressAction label={text("Xem câu trả lời")} context={reportTime(attempt.submittedAt)}
        {...actionProps(attempt)} /> },
  ];
  return <RecordTable label={text("Lịch sử lượt nộp")} columns={columns} rows={attempts.items}
    emptyMessage={text(attempts.total ? "Trang này không có lượt nộp."
      : quiz.applicabilityKnown ? "Chưa có lượt nộp." : "Thiếu dữ liệu lịch sử về việc giao quiz cho sinh viên này.")} />;
}

export default function StudentQuizHistoryPage() {
  const { classId, enrollmentId, quizId } = useParams();
  return <StudentQuizHistory key={`${classId}/${enrollmentId}/${quizId}`}
    classId={classId} enrollmentId={enrollmentId} quizId={quizId} />;
}

function StudentQuizHistory({ classId, enrollmentId, quizId }) {
  const text = useText();
  const { classData } = useClassrooms();
  const studentPath = studentProgressPath(classId, enrollmentId);
  const path = `${studentPath}/quizzes/${encodeURIComponent(quizId)}`;
  const controls = useInstructorParams("attemptPage");
  const { page } = controls;
  const attemptId = controls.params.get("attemptId");
  const request = useApiDataWithErrorToast(useCallback(() =>
    getStudentQuiz(path, page, attemptId), [path, page, attemptId]), null);
  const data = request.data;
  function actionProps(attempt) {
    const next = new URLSearchParams(controls.params);
    next.set("attemptId", attempt.id);
    next.delete("answers");
    return {
      to: `?${next}`, replace: Boolean(attemptId),
      onClick: attempt.id === attemptId ? request.refresh : undefined,
      "aria-current": attempt.id === attemptId ? "true" : undefined,
    };
  }
  return <div className="mx-auto max-w-5xl">
    <StudentReportHeader classId={classId}
      className={data?.className ?? classData(classId).classroom?.name}
      title={data?.quiz.title ?? text("Lịch sử lượt nộp quiz")}>
      {data && <InstructorLink className="btn-secondary"
        to={progressResultsPath(classId, "quizzes", quizId)}>{text("Kết quả của lớp")}</InstructorLink>}
    </StudentReportHeader>
    <ReportLoad request={request} poll>{({ student, quiz, attempts, review, reviewError }) => <>
      <StudentReportCard student={student}>
        <dl className="progress-set-summary">
          <div><dt>{text("Trạng thái")}</dt><dd><RecordStatus record={quiz} quiz /></dd></div>
          <div><dt>{text("Điểm chính thức", "Official grade")}</dt>
            <dd className="text-lg font-bold tabular-nums"><QuizScore record={quiz} points={quiz.statistics.bestPoints} maxPoints={quiz.maxPoints} /></dd></div>
          {quiz.submittedAt && <div><dt>{text("Lượt tính điểm (UTC+7)", "Graded submission (UTC+7)")}</dt>
            <dd>{reportTime(quiz.submittedAt)}{!quiz.canceled && <CreditedMakeup result={quiz} />}</dd></div>}
          <div><dt>{text("Hạn (UTC+7)")}</dt><dd><DueDate record={quiz} /></dd></div>
          <div><dt>{text("Lượt đã nộp")}</dt><dd><strong>{quiz.statistics.submissions}</strong></dd></div>
        </dl>
      </StudentReportCard>
      <section className="panel overflow-hidden">
        <h2 className="p-5 font-bold">{text("Lịch sử lượt nộp")}</h2>
        <QuizHistoryTable quiz={quiz} attempts={attempts} actionProps={actionProps} />
        <Pagination pagination={{ ...attempts, setPage: controls.setPage }} />
        {page > 0 && !attempts.items.length && <button className="btn-secondary m-4" onClick={() => controls.setPage(0)}>
          {text("Về trang đầu")}
        </button>}
      </section>
      {attemptId && <QuizAttemptReview quiz={quiz} data={review} error={reviewError} refresh={request.refresh}
        needsReview={controls.params.get("answers") === "review"}
        onFilter={checked => controls.set("answers", checked ? "review" : "")} />}
    </>}</ReportLoad>
  </div>;
}

export function QuizAttemptReview({ data, error, refresh, quiz, needsReview, onFilter, compact = false }) {
  const text = useText();
  return <section className={compact ? undefined : "mt-5"}>
    <ReportLoad request={{ data, error, refresh }}>{(data) => {
      const rows = data.answers.map((answer, index) => ({ ...answer, number: index + 1 }))
        .filter((answer) => !needsReview || ["INCORRECT", "BLANK"].includes(answer.outcome));
      return <div className={compact ? undefined : "panel overflow-hidden"}>
        <div className={compact ? "space-y-2 px-5 py-3" : "space-y-2 p-5"}>
          {!compact && <h2 className="font-bold">{text("Câu trả lời của lượt nộp")}</h2>}
          <dl className="progress-set-summary text-sm">
            <div><dt>{text("Thời điểm nộp (UTC+7)")}</dt><dd>{reportTime(data.attempt.submittedAt)}</dd></div>
            <div><dt>{text("Điểm lượt", "Attempt score")}</dt><dd><AttemptScore quiz={quiz} attempt={data.attempt} /></dd></div>
            {!compact && <div><dt>{text("Thời gian làm bài", "Duration")}</dt><dd><Duration seconds={data.attempt.durationSeconds} /></dd></div>}
          </dl>
          {data.hasUnknownAnswers && <p className="text-sm text-amber-800">{text("Dữ liệu của lượt nộp này chỉ cho phép đối chiếu những câu có đủ căn cứ.")}</p>}
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="accent-portal-purple" checked={needsReview}
              onChange={(event) => onFilter(event.target.checked)} />
            {text("Chỉ câu sai hoặc bỏ trống")}
          </label>
        </div>
        <ol className="divide-y divide-slate-200 border-t border-slate-200">
          {rows.map((answer) => <li key={answer.number} className={compact ? "space-y-2 px-5 py-3" : "space-y-2 p-5"}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold wrap-anywhere">{answer.number}. {answer.prompt ?? answer.questionId}</h3>
              <AnswerOutcome outcome={answer.outcome} />
            </div>
            {(answer.selectedOptions?.length > 0 || answer.selectedOption != null) && <p className="text-sm text-portal-muted wrap-anywhere">
              {text("Đã chọn")} <span className="font-medium text-portal-ink">
                {answer.selectedOptions?.length ? answer.selectedOptions.join(", ") : answer.selectedOption}
              </span>
            </p>}
          </li>)}
        </ol>
        {!rows.length && <p className="p-5 text-sm text-portal-muted">
          {text(needsReview ? "Không có câu sai hoặc bỏ trống xác định được." : "Không có câu trả lời để hiển thị.")}
        </p>}
      </div>;
    }}</ReportLoad>
  </section>;
}
