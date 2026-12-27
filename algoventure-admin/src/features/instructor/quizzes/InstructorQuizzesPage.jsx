import { Plus } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import TemplateTable from "../workspace/TemplateTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { PageHeader } from "../workspace/PageHeader";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import { archiveQuizTemplate, duplicateQuizTemplate, getQuizTemplates, quizTemplatePath } from "./quizTemplateService";
import { translateQuizError, validateQuizTemplate } from "./quizValidation";

export default function InstructorQuizzesPage() {
  const text = useText();
  const toast = useActionToast();
  const { open } = useInstructorNavigation();
  const [params] = useSearchParams();
  const classId = params.get("classId");
  const { data, loading, error, refresh } = useApiDataWithErrorToast(getQuizTemplates, []);
  const [busyId, setBusyId] = useState(null);

  async function archive(template) {
    const prompt = template.locked
      ? text(`Lưu trữ “${template.title}” khỏi thư viện? Quiz đã giao và kết quả trong lớp được giữ lại.`,
        `Archive “${template.title}” from the library? Classroom quizzes and results are kept.`)
      : text(`Xóa bản nháp “${template.title}”?`, `Delete draft “${template.title}”?`);
    if (busyId || !window.confirm(prompt)) return;
    setBusyId(template.id);
    try {
      await archiveQuizTemplate(template.id);
      await refresh();
      toast(template.locked ? text("Đã lưu trữ bộ câu hỏi.", "Quiz template archived.")
        : text("Đã xóa bản nháp bộ câu hỏi.", "Quiz draft deleted."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setBusyId(null);
    }
  }

  async function duplicate(template) {
    if (busyId) return;
    setBusyId(template.id);
    try {
      const copy = await duplicateQuizTemplate(template.id);
      open(quizTemplatePath(copy.id, "edit", classId));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setBusyId(null);
    }
  }

  const columns = [
    { key: "title", title: text("Tên bộ câu hỏi", "Quiz name"), layout: "primary", render: item => item.title },
    { key: "questions", title: text("Số câu hỏi"), render: item => item.questions.length },
    { key: "status", title: text("Trạng thái"), render: item => item.locked ? text("Đã khóa", "Locked") : text("Bản nháp") },
    { key: "actions", title: text("Thao tác"), layout: "actions", render: item => {
      const validation = validateQuizTemplate(item);
      const removeLabel = item.locked ? text("Lưu trữ", "Archive") : text("Xóa bản nháp", "Delete draft");
      return <>
        {validation && <p className="quiz-field-error mb-2 text-sm">{translateQuizError(validation, text)}</p>}
        <div className="table-actions">
          <InstructorLink className="btn-row-action" to={quizTemplatePath(item.id, "edit", classId)}>
            {item.locked ? text("Xem chi tiết") : validation ? text("Chỉnh sửa bản nháp", "Edit draft") : text("Chỉnh sửa")}
          </InstructorLink>
          {!validation && <>
            <InstructorLink className="btn-row-action" to={quizTemplatePath(item.id, "assign", classId)}>
              {text("Giao cho lớp", "Assign to class")}
            </InstructorLink>
            <button type="button" className="btn-row-action" disabled={busyId !== null} onClick={() => void duplicate(item)}>
              {text("Nhân bản đề", "Duplicate template")}
            </button>
          </>}
          <button type="button" disabled={busyId !== null} aria-label={`${removeLabel} · ${item.title}`}
            className="btn-row-action btn-row-action-danger" onClick={() => void archive(item)}>
            {removeLabel}
          </button>
        </div>
      </>;
    } },
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <InstructorBackLink />
      <PageHeader title={classId ? text("Chọn quiz từ thư viện", "Choose a quiz from the library") : text("Thư viện quiz", "Quiz library")}>
        <InstructorLink className="btn-primary" to={quizTemplatePath(null, "new", classId)}>
          <Plus size={17} aria-hidden="true" />{text("Tạo bộ câu hỏi")}
        </InstructorLink>
      </PageHeader>
      <section className="panel overflow-hidden">
        <TemplateTable quiz label={text("Thư viện quiz", "Quiz library")} templates={data} columns={columns}
          status={error ? <div className="space-y-2 p-5" role="alert"><p>{text(error)}</p>
            <button type="button" className="btn-secondary" onClick={refresh}>{text("Thử lại")}</button></div>
            : loading ? <p className="p-5" role="status">{text("Đang tải…")}</p> : null} />
      </section>
    </div>
  );
}
