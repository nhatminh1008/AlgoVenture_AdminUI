import { useCallback, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import { useApiData } from "../../../shared/hooks/useApiData";
import AdminDetailsDialog from "../../admin/AdminDetailsDialog";
import { ReportLoad } from "./ProgressReporting";
import { PracticeHistoryTable } from "./StudentPracticeHistoryPage";
import { QuizAttemptReview, QuizHistoryTable } from "./StudentQuizHistoryPage";
import { getPracticeHistory, getStudentQuiz } from "./progressService";

export default function StudentHistoryDialog({ name, path, quiz = false, onClose }) {
  const text = useText();
  const [page, setPage] = useState(0);
  const [attemptId, setAttemptId] = useState(null);
  const [returnTo, setReturnTo] = useState(null);
  const [needsReview, setNeedsReview] = useState(false);
  const request = useApiData(useCallback(() => quiz
    ? getStudentQuiz(path, page, attemptId)
    : getPracticeHistory(path, page), [quiz, path, page, attemptId]), null);
  const attempts = !attemptId && !request.error && request.data?.attempts;
  const title = attemptId ? text("Câu trả lời", "Answers") : text("Lịch sử làm bài", "Attempt history");

  function changePage(nextPage) {
    setReturnTo(null);
    setPage(nextPage);
  }

  function backToHistory() {
    setReturnTo(attemptId);
    setAttemptId(null);
    setNeedsReview(false);
  }

  return <AdminDetailsDialog className="progress-history-dialog" title={`${title} – ${name}`}
    onClose={onClose} closeOnBackdrop
    headerStart={attemptId && <button type="button" className="btn-row-action btn-row-action-icon progress-icon"
      aria-label={text("Quay lại lịch sử", "Back to history")} autoFocus onClick={backToHistory}>
      <ArrowLeft aria-hidden="true" />
    </button>}
    footer={attempts?.pages > 1 && <Pagination pagination={{ ...attempts, setPage: changePage }} />}>
    <ReportLoad request={request} poll>{data => {
      if (!quiz) return <PracticeHistoryTable attempts={data.attempts} />;
      if (attemptId) return <QuizAttemptReview compact quiz={data.quiz} data={data.review} error={data.reviewError}
        refresh={request.refresh} needsReview={needsReview} onFilter={setNeedsReview} />;
      return <QuizHistoryTable compact quiz={data.quiz} attempts={data.attempts}
        actionProps={attempt => ({ onClick: () => setAttemptId(attempt.id), autoFocus: attempt.id === returnTo })} />;
    }}</ReportLoad>
  </AdminDetailsDialog>;
}
