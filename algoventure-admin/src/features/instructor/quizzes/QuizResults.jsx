import { completionLabel, resultReason } from "../reports/gradeSummary";
import { useCallback } from "react";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { usePagination } from "../../../shared/hooks/usePagination";
import { getQuizQuestionResults } from "../reports/progressService";
import { DurationSummary } from "../reports/AttemptStatistics";
import { ReportLoad } from "../reports/ProgressReporting";
import { useInstructorParams } from "../workspace/useInstructorParams";

export default function QuizQuestionResults({ classId, quizId, canceled }) {
  const text = useText();
  const locale = useLocale();
  const request = useApiDataWithErrorToast(useCallback(() => getQuizQuestionResults(classId, quizId), [classId, quizId]), null);
  const pagination = usePagination(request.data?.questions ?? [], quizId, useInstructorParams("questionPage"));
  const columns = [
    { key: "question", title: text("Câu hỏi"), layout: "primary", render: (question) => <strong>{question.prompt ?? question.questionId}</strong> },
    { key: "correct", title: text("Đúng", "Correct"), render: question => question.correct != null ? completionLabel(question.correct, question.comparable, locale) : "—" },
    { key: "incorrect", title: text("Sai / lượt đối chiếu được"), render: (question) => question.comparable
      ? `${question.incorrect} / ${question.comparable}` : "—" },
    { key: "blank", title: text("Bỏ trống"), render: (question) => question.blank },
    { key: "choices", title: text("Số lượt chọn", "Selections"), render: question => question.options?.length
      ? <ul className="space-y-1">{question.options.map(option => <li className="wrap-anywhere" key={option.id}>
        <strong>{completionLabel(option.selected, question.comparable, locale)}</strong> · {option.text} {option.correct && <span className="text-emerald-700">{text("(đúng)", "(correct)")}</span>}
      </li>)}</ul> : "—" },
    { key: "unknown", title: text("Không đủ dữ liệu"), render: (question) => question.unknown },
  ];
  return <ReportLoad request={request}>{data => <section className="panel overflow-hidden">
    <div className="space-y-2 p-5">
      <h2 className="flex flex-wrap items-center gap-2 font-bold">{text("Thống kê theo câu hỏi", "Question statistics")}
        {canceled && <span className="instructor-badge">{text("Đã hủy", "Canceled")}</span>}
      </h2>
      {canceled && <p className="text-sm">{text(
        "Các lượt nộp dưới đây chỉ dùng để tra cứu. Đợt đã hủy không tính vào điểm và tiến độ hiện tại.",
        "These submissions are shown for reference. The canceled assessment does not count toward current grades or progress.")}</p>}
      <p className="text-sm">
        {text("Lượt nộp", "Submissions")} · {data.submissions}
        &nbsp; {text("Nộp chủ động", "Manual submissions")} · {data.manualSubmissions}
        &nbsp; {text("Tự nộp", "Automatic submissions")} · {data.automaticSubmissions}
      </p>
      {data.submissionReasons && <p className="text-sm text-portal-muted">
        {Object.entries(data.submissionReasons).map(([reason, count]) => `${resultReason(reason, text)} (${count})`).join(" · ")}
      </p>}
      <DurationSummary data={data} />
      {!canceled && <p className="text-sm text-portal-muted">{text(
        "Tính từng lượt nộp hợp lệ của sinh viên còn trong lớp, kể cả lượt thay thế. Tỷ lệ mỗi câu tính trên các lượt xác định được đúng, sai hoặc bỏ trống.",
        "Includes all valid submissions by current students, including replacement attempts. Question rates use all identifiable correct, incorrect and blank answers.")}</p>}
    </div>
    {data.submissions > 0 ? <>
      <RecordTable label={text("Kết quả quiz theo câu hỏi")} columns={columns}
        rows={pagination.items.map((row) => ({ ...row, id: row.questionId }))}
        emptyMessage={text("Chưa có câu hỏi để đối chiếu.")} />
      <Pagination pagination={pagination} />
    </> : <p className="px-5 pb-5 text-sm text-portal-muted">{text("Chưa có lượt nộp trong lớp.")}</p>}
  </section>}</ReportLoad>;
}
