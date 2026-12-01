import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { useState } from "react";
import { Lock, Pencil, Send } from "lucide-react";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { useClassrooms } from "../workspace/useClassrooms";
import QuizPreview from "./QuizPreview";
import { canAddQuizRecipients, canEditQuiz, getQuizStatusLabel } from "./quizStatus";
import QuizAdditionalRecipients from "./QuizAdditionalRecipients";
import { progressResultsPath } from "../workspace/useInstructorNavigation";
import QuizQuestionResults from "./QuizResults";
import { copyQuizToLibrary, quizTemplatePath } from "./quizTemplateService";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";

export default function QuizDetailPage() {
  const text = useText();
  const { classId, quizId } = useParams();
  const location = useLocation();
  const { classes, quizzes } = useClassrooms();
  const classroom = classes.find((item) => item.id === classId);
  const quiz = quizzes.find(
    (item) => item.id === quizId && item.classId === classId,
  );
  if (classroom && !quiz) return <Navigate replace to={quizTemplatePath(quizId, "edit", classId)} />;
  if (!classroom)
    return (
      <div className="panel p-8">
        <h1 className="text-xl font-bold">
          {text("Không tìm thấy bộ câu hỏi trong lớp này")}
        </h1>
        <InstructorBackLink />
      </div>
    );
  const params = new URLSearchParams(location.search);
  if (quiz.status !== "Draft" && params.get("tab") === "results") {
    return <Navigate to={progressResultsPath(classId, "quizzes", quizId, params)}
      state={location.state} replace />;
  }

  if (params.get("tab") === "recipients") {
    return <QuizAdditionalRecipients key={quiz.id} classroom={classroom} quiz={quiz}
      available={canAddQuizRecipients(quiz, classroom.archivedAt)} />;
  }
  return <QuizDetailContent key={quiz.id} classroom={classroom} quiz={quiz}
    showQuestions={quiz.status !== "Draft" && params.get("tab") === "questions"} />;
}
function QuizDetailContent({ classroom, quiz, showQuestions }) {
  const text = useText();
  const toast = useActionToast();
  const { markQuizClosed } = useClassrooms();
  const { finish } = useInstructorNavigation();
  const [closing, setClosing] = useState(false);
  const [copying, setCopying] = useState(false);
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];

  async function copyToLibrary() {
    setCopying(true);
    try {
      const template = await copyQuizToLibrary(classroom.id, quiz.id);
      finish({ to: quizTemplatePath(template.id, "edit"), message: text("Đã sao chép quiz vào thư viện.", "Quiz copied to the library.") });
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setCopying(false);
    }
  }

  async function close() {
    if (closing || !window.confirm(text(
      "Đóng bài trắc nghiệm? Học viên sẽ dừng nộp bài mới. Kết quả đã ghi được giữ lại.",
      "Close this quiz? Learners will no longer be able to submit. Existing results are kept.",
    ))) return;
    setClosing(true);
    try {
      await markQuizClosed(quiz.id);
      toast(text("Đã đóng bài trắc nghiệm.", "Quiz closed."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <InstructorBackLink />
      <InstructorLink className="instructor-touch-link mb-2 flex w-fit text-sm font-semibold text-portal-purple-strong"
        to={`/instructor/classes/${classroom.id}?tab=quizzes`}>{text("Lớp")} · {classroom.name}</InstructorLink>
      <PageHeader
        title={quiz.title}
      >
        {quiz.status !== "Draft" && (
          <InstructorLink className="btn-secondary" to={progressResultsPath(classroom.id, "quizzes", quiz.id)}>
            {text("Xem kết quả", "View results")}
          </InstructorLink>
        )}
        {quiz.status !== "Draft" && <InstructorLink className="btn-secondary" to={showQuestions ? "?" : "?tab=questions"}
          replace>{showQuestions ? text("Xem nội dung quiz", "View quiz content") : text("Kết quả theo câu hỏi", "Results by question")}</InstructorLink>}
        {quiz.status !== "Draft" && <button type="button" className="btn-secondary" disabled={copying} onClick={() => void copyToLibrary()}>
          {text("Sao chép vào thư viện", "Copy to quiz library")}
        </button>}
        {canEditQuiz(quiz, classroom.archivedAt) && <>
          <InstructorLink className="btn-secondary" to={`/instructor/classes/${classroom.id}/quizzes/${quiz.id}/edit`}>
            <Pencil size={16} />{text("Chỉnh sửa bản nháp")}
          </InstructorLink>
          <InstructorLink className="btn-primary" to={`/instructor/classes/${classroom.id}/quizzes/${quiz.id}/edit?assign=1`}>
            <Send size={16} />{text("Giao cho lớp", "Assign to class")}
          </InstructorLink>
        </>}
        {canAddQuizRecipients(quiz, classroom.archivedAt) && (
          <InstructorLink className="btn-primary" to="?tab=recipients">
            <Send size={16} aria-hidden="true" />{text("Giao bổ sung", "Assign to more students")}
          </InstructorLink>
        )}
        {quiz.status === "Published" && !quiz.archivedAt && !classroom.archivedAt && (
          <button type="button" className="btn-secondary" disabled={closing} onClick={close}>
            <Lock aria-hidden="true" size={16} />
            {closing ? text("Đang lưu…") : text("Đóng bài trắc nghiệm", "Close quiz")}
          </button>
        )}
      </PageHeader>
      {showQuestions ? <QuizQuestionResults classId={classroom.id} quizId={quiz.id} /> : <>
      <section className="instructor-compact-panel panel mb-6 space-y-3 p-6">
        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
          <span className="font-semibold text-portal-purple-strong">
            {text(getQuizStatusLabel(quiz))}
          </span>
          {classroom.archivedAt && <span>{text("Lớp đã lưu trữ")}</span>}
          <span>{questions.length} {text(" câu hỏi")}</span>
          <span>
            {questions.reduce((sum, question) => sum + (question?.points ?? 0), 0)}{" "}
            {text("điểm")}
          </span>
          <span>{quiz.due ? `${text("Hạn (UTC+7)")} · ${quiz.due.split("-").reverse().join("/") + (quiz.dueTime ? " " + quiz.dueTime.slice(0, 5) : "")}` : text("Chưa đặt hạn")}</span>
          <span>{text("Nộp một lần", "One submission")}</span>
          {quiz.recipientCount != null && <span>{quiz.recipientCount} {text("sinh viên nhận bài", quiz.recipientCount === 1 ? "recipient" : "recipients")}</span>}
        </div>
        {quiz.description && (
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
            {quiz.description}
          </p>
        )}
      </section>
      <QuizPreview quiz={quiz} />
      </>}
    </div>
  );
}
