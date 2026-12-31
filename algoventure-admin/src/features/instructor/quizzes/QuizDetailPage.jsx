import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { useState } from "react";
import { Pencil, Send } from "lucide-react";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { useClassrooms } from "../workspace/useClassrooms";
import QuizPreview from "./QuizPreview";
import { canAddQuizRecipients, canEditQuiz, getQuizStatusLabel } from "./quizStatus";
import { workPath, mayAssign } from "../workspace/assessmentPolicy";
import { progressResultsPath } from "../workspace/useInstructorNavigation";
import QuizQuestionResults from "./QuizResults";
import { copyQuizToLibrary, quizTemplatePath } from "./quizTemplateService";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";

export default function QuizDetailPage() {
  const text = useText();
  const { classId, quizId } = useParams();
  const location = useLocation();
  const { classroom, quizzes } = useClassrooms().classData(classId);
  const quiz = quizzes.find(item => item.id === quizId);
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
    const canAdd = mayAssign(classroom) && canAddQuizRecipients(quiz, classroom.archivedAt);
    return <Navigate replace to={workPath(classId, quizId, canAdd ? "recipients" : null)} />;
  }
  return <QuizDetailContent key={quiz.id} classroom={classroom} quiz={quiz}
    showQuestions={quiz.status !== "Draft" && params.get("tab") === "questions"} />;
}
function QuizDetailContent({ classroom, quiz, showQuestions }) {
  const text = useText();
  const toast = useActionToast();
  const { finish } = useInstructorNavigation();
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
        {mayAssign(classroom) && canEditQuiz(quiz, classroom.archivedAt) && <>
          <InstructorLink className="btn-secondary" to={`/instructor/classes/${classroom.id}/quizzes/${quiz.id}/edit`}>
            <Pencil size={16} />{text("Chỉnh sửa bản nháp")}
          </InstructorLink>
          <InstructorLink className="btn-primary" to={`/instructor/classes/${classroom.id}/quizzes/${quiz.id}/edit?assign=1`}>
            <Send size={16} />{text("Giao cho lớp", "Assign to class")}
          </InstructorLink>
        </>}
        {mayAssign(classroom) && canAddQuizRecipients(quiz, classroom.archivedAt) && (
          <InstructorLink className="btn-primary" to="?tab=recipients">
            <Send size={16} aria-hidden="true" />{text("Giao bổ sung", "Assign to more students")}
          </InstructorLink>
        )}
        {quiz.status !== "Draft" && <InstructorLink className="btn-secondary" to={workPath(classroom.id, quiz.id)}>
          {text("Quản lý bài", "Manage work")}
        </InstructorLink>}
      </PageHeader>
      {quiz.parentId && <p className="mb-4 text-sm">
        {quiz.status === "Canceled"
          ? text("Đợt bù đã hủy của", "Canceled makeup for")
          : text("Đợt bù do lỗi hệ thống. Điểm hợp lệ cao nhất được tính một lần cho", "System incident makeup. The highest valid score counts once toward")}{" "}
        <InstructorLink className="font-semibold underline" to={workPath(classroom.id, quiz.parentId)}>
          {text("bài gốc", "the original assessment")} · #{quiz.parentId.slice(-8)}
        </InstructorLink>
      </p>}
      {showQuestions ? <QuizQuestionResults classId={classroom.id} quizId={quiz.id} canceled={quiz.status === "Canceled"} /> : <>
      <section className="instructor-compact-panel panel mb-6 space-y-3 p-6">
        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
          <span className="font-semibold text-portal-purple-strong">
            {text(getQuizStatusLabel(quiz))}
          </span>
          {classroom.archivedAt && <span>{text("Lớp đã lưu trữ")}</span>}
          <span>{questions.length} {text(" câu hỏi")}</span>
          <span>
            {questions.reduce((sum, question) => sum + (question?.points ?? 0), 0)}{" "}
            {text("tổng trọng số", "total weight")}
          </span>
          <span>{quiz.due ? `${text("Hạn (UTC+7)")} · ${quiz.due.split("-").reverse().join("/") + (quiz.dueTime ? " " + quiz.dueTime.slice(0, 5) : "")}` : text("Chưa đặt hạn")}</span>
          <span>{text("Nộp một lần", "One submission")}</span>
          {quiz.durationMinutes && <span>{quiz.durationMinutes} {text("phút", "minutes")}</span>}
          {quiz.answersPublished && <span>{text("Đã công bố đáp án", "Answers published")}</span>}
          {quiz.recipientCount != null && <span>{quiz.recipientCount} {text("sinh viên từng được giao", quiz.recipientCount === 1 ? "total recipient" : "total recipients")}</span>}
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
