import { useState } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { PageHeader } from "../workspace/PageHeader";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import QuizEditorForm from "./QuizEditorForm";
import QuizPreview from "./QuizPreview";
import { duplicateQuizTemplate, getQuizTemplates, quizTemplatePath } from "./quizTemplateService";

export default function QuizEditorPage() {
  const { templateId, classId, quizId } = useParams();
  const [params] = useSearchParams();
  if (classId) {
    return <Navigate replace to={quizTemplatePath(quizId, params.get("assign") === "1" ? "assign" : "edit", classId)} />;
  }
  const preferredClassId = params.get("classId");
  return templateId ? <StoredQuizEditor key={templateId} id={templateId} preferredClassId={preferredClassId} />
    : <QuizEditorForm preferredClassId={preferredClassId} />;
}

function StoredQuizEditor({ id, preferredClassId }) {
  const text = useText();
  const toast = useActionToast();
  const { finish } = useInstructorNavigation();
  const { data, loading, error, refresh } = useApiDataWithErrorToast(getQuizTemplates, []);
  const [copying, setCopying] = useState(false);
  const template = data.find(item => item.id === id);

  async function duplicate() {
    setCopying(true);
    try {
      const copy = await duplicateQuizTemplate(template.id);
      finish({ to: quizTemplatePath(copy.id, "edit", preferredClassId), message: text("Đã nhân bản đề quiz.", "Quiz duplicated.") });
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setCopying(false);
    }
  }

  if (loading) return <p role="status">{text("Đang tải…")}</p>;
  if (error) return <div className="panel space-y-2 p-5" role="alert"><p>{text(error)}</p>
    <button type="button" className="btn-secondary" onClick={refresh}>{text("Thử lại")}</button></div>;
  if (!template) return <div className="panel space-y-3 p-5"><InstructorBackLink />
    <h1 className="text-xl font-bold">{text("Không tìm thấy bộ câu hỏi")}</h1></div>;

  if (!template.locked) return <QuizEditorForm key={template.id} existing={template} preferredClassId={preferredClassId} />;
  return (
    <div className="mx-auto max-w-6xl">
      <InstructorBackLink />
      <PageHeader title={template.title}>
        <button type="button" className="btn-secondary" disabled={copying} onClick={() => void duplicate()}>
          {text("Nhân bản đề", "Duplicate template")}
        </button>
        <InstructorLink className="btn-primary" to={quizTemplatePath(template.id, "assign", preferredClassId)}>
          {text("Giao cho lớp", "Assign to class")}
        </InstructorLink>
      </PageHeader>
      <p className="mb-4 text-sm text-portal-muted">{text("Đề quiz đã được giao. Hãy nhân bản để chỉnh sửa.",
        "This quiz template has been assigned. Duplicate it to make changes.")}</p>
      <QuizPreview quiz={template} />
    </div>
  );
}
