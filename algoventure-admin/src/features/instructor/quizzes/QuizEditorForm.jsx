import { useActionToast } from "../../../shared/components/useActionToast";
import Pagination from "../../../shared/components/Pagination";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useText } from "../../../preferences/preferencesContext";
import { useEffect, useRef, useState } from "react";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { Eye, Plus, Save, Send } from "lucide-react";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import {
  createQuestion, quizQuestionPayload, DUPLICATE_CHOICE, MAX_QUESTIONS, quizFieldProps, quizQuestionIndex, translateQuizError, validateQuizFields,
} from "./quizValidation";
import QuizPreview from "./QuizPreview";
import QuizQuestionEditor from "./QuizQuestionEditor";
import QuizFieldError from "./QuizFieldError";
import { quizTemplatePath, saveQuizTemplate } from "./quizTemplateService";

function fieldKey(form, field) {
  const question = form.questions[quizQuestionIndex(field)];
  if (!question) return field;
  const suffix = field.replace(/^questions\[\d+\]/, "");
  const option = /^\.options\[(\d+)\]/.exec(suffix);
  return JSON.stringify(option ? [question.id, question.options?.[Number(option[1])]?.id, "option"] : [question.id, suffix]);
}

function editorField(path) {
  if (/^questions\[\d+\]\.options\[\d+\](?:\.id|\.<list element>)?$/.test(path))
    return path.replace(/(?:\.id|\.<list element>)?$/, ".text");
  if (/^questions\[\d+\](?:\.id|\.<list element>)$/.test(path)) return path.split(".")[0];
  return path;
}

export default function QuizEditorForm({ existing, preferredClassId }) {
  const text = useText();
  const toast = useActionToast();
  const { finish } = useInstructorNavigation();
  const controls = useInstructorParams("editorPage");
  const [form, setForm] = useState(() =>
    existing
      ? { ...existing, questions: existing.questions.map(quizQuestionPayload) }
      : {
          title: "",
          description: "",
          questions: [createQuestion()],
        },
  );
  const pagination = usePagination(form.questions, form.id, controls);
  const [isSaving, setIsSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [touchedFields, setTouchedFields] = useState(() => new Set());
  const [serverErrors, setServerErrors] = useState({});
  const [fieldFocus, setFieldFocus] = useState(null);
  const editor = useRef(null);
  const handledFocus = useRef(null);
  const submitting = useRef(false);
  const errors = { ...serverErrors, ...validateQuizFields(form) };
  const preview = controls.params.get("preview") === "1" && !Object.keys(errors).length;

  useEffect(() => {
    if (!fieldFocus || handledFocus.current === fieldFocus) return;
    const fields = Array.from(editor.current?.querySelectorAll("[data-quiz-field]") ?? []);
    const target = fields.find((input) => input.dataset.quizField === fieldFocus.field)
      ?? fields.find((input) => input.dataset.quizField === fieldFocus.field.split(".")[0]);
    if (target) {
      target.focus();
      handledFocus.current = fieldFocus;
    }
  }, [fieldFocus, pagination.page]);

  function markTouched(field) {
    const key = fieldKey(form, field);
    setTouchedFields((current) => current.has(key) ? current : new Set([...current, key]));
  }

  function touchField(event) {
    const field = event.target.dataset.quizField;
    if (field) markTouched(field);
  }

  function visibleError(field) {
    const error = errors[field];
    if (error && (showErrors || error === DUPLICATE_CHOICE || touchedFields.has(fieldKey(form, field)))) return error;
    return undefined;
  }

  function revealErrors(invalidFields) {
    const field = Object.keys(invalidFields)[0];
    if (!field) return false;
    setShowErrors(true);
    const questionIndex = quizQuestionIndex(field);
    if (questionIndex >= 0) pagination.setPage(Math.floor(questionIndex / 10));
    setFieldFocus({ field });
    return true;
  }

  function update(field, value) {
    setServerErrors({});
    setForm((previous) => ({ ...previous, [field]: value }));
  }
  function updateQuestion(id, values) {
    setServerErrors({});
    if (Object.hasOwn(values, "correctOptionIds")) {
      const index = form.questions.findIndex((question) => question.id === id);
      markTouched(`questions[${index}].correctOptionIds`);
    }
    setForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question) =>
        question.id === id ? { ...question, ...values } : question,
      ),
    }));
  }
  function move(index, direction) {
    const questions = [...form.questions];
    [questions[index], questions[index + direction]] = [
      questions[index + direction],
      questions[index],
    ];
    update("questions", questions);
  }
  async function save(assign = false) {
    if (submitting.current || revealErrors(assign ? errors : validateQuizFields(form, { draft: true }))) return;
    submitting.current = true;
    setIsSaving(true);
    try {
      const template = await saveQuizTemplate(form, existing?.id);
      const library = preferredClassId ? `/instructor/quizzes?${new URLSearchParams({ classId: preferredClassId })}` : "/instructor/quizzes";
      finish({ to: assign ? quizTemplatePath(template.id, "assign", preferredClassId) : library,
        message: text("Đã lưu bản nháp bộ câu hỏi.") });
    } catch (failure) {
      const fields = Object.fromEntries(Object.entries(failure.fields ?? {}).map(([path, message]) => [editorField(path), message]));
      if (revealErrors(fields)) setServerErrors(fields);
      else toast(translateQuizError(failure.message, text), true);
    } finally {
      submitting.current = false;
      setIsSaving(false);
    }
  }
  function showPreview() {
    if (!revealErrors(errors)) controls.set("preview", "1", true);
  }
  if (controls.params.has("preview") && !preview) {
    return <div className="panel p-8">
      <button type="button" className="btn-secondary" onClick={() => controls.set("preview", "", true)}>
        {text("Quay lại soạn câu hỏi", "Back to quiz editor")}
      </button>
      <p role="alert">{text("Cần bộ câu hỏi hoàn chỉnh để xem trước.", "Complete the quiz to preview it.")}</p>
    </div>;
  }
  return (
    <div className={`mx-auto max-w-6xl${preview ? "" : " instructor-authoring"}`}>
      {preview ? <button type="button" className="btn-secondary mb-4" onClick={() => controls.set("preview", "", true)}>
        {text("Quay lại soạn câu hỏi", "Back to quiz editor")}
      </button> : <InstructorBackLink />}
      <PageHeader
        title={
          preview
            ? text("Làm thử bộ câu hỏi")
            : existing
              ? text("Chỉnh sửa bản nháp")
              : text("Tạo bộ câu hỏi")
        }
      >
        {!preview && (
          <div className="instructor-action-bar quiz-editor-actions flex flex-wrap items-center gap-2">
            <InstructorBackLink plain className="btn-secondary">{text("Hủy", "Cancel")}</InstructorBackLink>
            <button
              className="btn-secondary"
              disabled={isSaving}
              onClick={showPreview}
            >
              <Eye size={16} />
              {text("Xem trước")}
            </button>
            <button
              className="btn-secondary"
              disabled={isSaving}
              onClick={() => save()}
            >
              <Save size={16} />
              {text("Lưu bản nháp")}
            </button>
            <button
              className="btn-primary"
              disabled={isSaving}
              onClick={() => save(true)}
            >
              <Send size={16} />
              {isSaving ? text("Đang lưu…") : text("Giao cho lớp", "Assign to class")}
            </button>
          </div>
        )}
      </PageHeader>
      {preview ? (
        <QuizPreview quiz={form} />
      ) : (
        <div className="quiz-editor-workspace" ref={editor} onChangeCapture={touchField} onBlurCapture={touchField}>
          <section className="instructor-compact-panel panel space-y-5 p-6">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">
                {text("Bản nháp · Một đáp án đúng/câu")}
              </span>
            </div>
            <label className="block">
              <span className="field-label">{text("Tên bộ câu hỏi *")}</span>
              <input
                className="field"
                {...quizFieldProps("title", visibleError("title"))}
                aria-label={text("Tên bộ câu hỏi *")}
                disabled={isSaving}
                maxLength={100}
                value={form.title}
                onChange={(event) => update("title", event.target.value)}
                placeholder={text("VD: Kiểm tra kiến thức Bubble Sort")}
              />
              <QuizFieldError field="title" error={visibleError("title")} />
            </label>
            <label className="block">
              <span className="field-label">{text("Hướng dẫn")}</span>
              <textarea
                className="field"
                {...quizFieldProps("description", visibleError("description"))}
                aria-label={text("Hướng dẫn")}
                disabled={isSaving}
                rows={3}
                maxLength={1000}
                value={form.description}
                onChange={(event) =>
                  update("description", event.target.value)
                }
                placeholder={text("Nội dung và mục tiêu của bộ câu hỏi...")}
              />
              <QuizFieldError field="description" error={visibleError("description")} />
            </label>
            <QuizFieldError field="materialIds" error={visibleError("materialIds")} />
            <QuizFieldError field="due" error={visibleError("due")} />
          </section>
          <aside className="quiz-editor-summary min-w-0 space-y-5">
            <section className="instructor-compact-panel panel p-5">
              <h2 className="mb-4 font-bold text-slate-900">
                {text("Tổng quan bộ câu hỏi")}
              </h2>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">{text("Số câu hỏi")}</dt>
                  <dd className="font-semibold">{form.questions.length}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">{text("Tổng trọng số", "Total weight")}</dt>
                  <dd className="font-semibold">
                    {form.questions.reduce(
                      (sum, question) => sum + (Number(question.points) || 0),
                      0,
                    )}
                  </dd>
                </div>
              </dl>
              <nav className="quiz-question-nav" aria-label={text("Danh sách câu hỏi")}>{pagination.items.map((question, offset) => <a key={question.id} href={`#question-${question.id}`}>{pagination.page * 10 + offset + 1}</a>)}</nav>
            </section>
            {form.questions.length >= MAX_QUESTIONS && visibleError("questions") && (
              <div className="panel p-4" tabIndex={-1} {...quizFieldProps("questions", visibleError("questions"))}>
                <QuizFieldError field="questions" error={visibleError("questions")} />
              </div>
            )}
          </aside>
          <div className="quiz-editor-questions min-w-0 space-y-5">
            <Pagination pagination={pagination} />
            {pagination.items.map((question, offset) => (
              <QuizQuestionEditor
                visibleError={visibleError}
                key={question.id}
                question={question}
                index={pagination.page * 10 + offset}
                isSaving={isSaving}
                isLast={pagination.page * 10 + offset === form.questions.length - 1}
                onChange={(values) => updateQuestion(question.id, values)}
                onMove={(direction) => move(pagination.page * 10 + offset, direction)}
                onRemove={() =>
                  update("questions", form.questions.filter((item) => item.id !== question.id))
                }
              />
            ))}
            <button
              className="btn-secondary w-full border-dashed"
              {...(form.questions.length < MAX_QUESTIONS ? quizFieldProps("questions", visibleError("questions")) : {})}
              disabled={isSaving || form.questions.length >= MAX_QUESTIONS}
              onClick={() => {
                pagination.setPage(Math.floor(form.questions.length / 10));
                update("questions", [...form.questions, createQuestion()]);
              }}
            >
              <Plus size={17} />
              {text("Thêm câu hỏi (")}{form.questions.length}/{MAX_QUESTIONS})
            </button>
            {form.questions.length < MAX_QUESTIONS && <QuizFieldError field="questions" error={visibleError("questions")} />}
          </div>
        </div>
      )}
    </div>
  );
}
