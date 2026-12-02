import { useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Send } from "lucide-react";
import { useAuth } from "../../../auth/useAuth";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { pendingDelivery } from "../assignments/deliveryIntent";
import ClassroomWorkSettings from "../workspace/ClassroomWorkSettings";
import { workSettings } from "../workspace/classroomWorkPolicy";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { PageHeader } from "../workspace/PageHeader";
import StudentRecipientPicker from "../workspace/StudentRecipientPicker";
import { eligibleStudentIds, selectedStudentIds } from "../workspace/studentRecipients";
import { useClassrooms } from "../workspace/useClassrooms";
import { useClassroomDeadline } from "../workspace/useClassroomDeadline";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import { deliverQuizTemplate, getQuizTemplates, quizTemplatePath } from "./quizTemplateService";
import { translateQuizError, validateQuizTemplate } from "./quizValidation";

export default function QuizTemplateDeliveryPage() {
  const { templateId } = useParams();
  const [params] = useSearchParams();
  const classId = params.get("classId") ?? "";
  return <QuizDelivery key={`${templateId}:${classId}`} templateId={templateId} preferredClassId={classId} />;
}

function QuizDelivery({ templateId, preferredClassId }) {
  const text = useText();
  const toast = useActionToast();
  const { user } = useAuth();
  const { classes, students, refresh } = useClassrooms();
  const { finish } = useInstructorNavigation();
  const { data, loading, error, refresh: refreshTemplates } = useApiDataWithErrorToast(getQuizTemplates, []);
  const template = data.find(item => item.id === templateId);
  const activeClasses = classes.filter(item => !item.archivedAt);
  const [classId, setClassId] = useState(() => activeClasses.some(item => item.id === preferredClassId) ? preferredClassId : "");
  const classroom = activeClasses.find(item => item.id === classId);
  const [settings, setSettings] = useState({ due: "" });
  const [selection, setSelection] = useState(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const roster = students.filter(student => student.classId === classId);
  const eligible = eligibleStudentIds(roster);
  const recipients = selectedStudentIds(eligible, selection);
  const validation = template ? validateQuizTemplate(template) : "";
  const deadline = useClassroomDeadline(settings, Boolean(template && !validation), { required: false });

  async function deliver(event) {
    event.preventDefault();
    if (!user?.id || !template || validation || !classroom || !recipients.length || submitting.current || !deadline.validate()) return;
    submitting.current = true;
    setBusy(true);
    setSelection(recipients);
    try {
      const values = { quizTemplateId: template.id, due: settings.due || null, ...workSettings(settings),
        recipientUserIds: [...recipients].sort() };
      const intent = pendingDelivery(window.sessionStorage, user.id, classId, values);
      const quiz = await deliverQuizTemplate(classId, { ...values, deliveryRequestId: intent.id });
      intent.acknowledge();
      await refresh();
      finish({ to: `/instructor/classes/${classId}/quizzes/${quiz.id}`,
        message: text(`Đã giao quiz cho ${quiz.recipientCount} sinh viên.`,
          `Quiz assigned to ${quiz.recipientCount} ${quiz.recipientCount === 1 ? "student" : "students"}.`) });
    } catch (failure) {
      if (deadline.showServerError(failure.fields)) return;
      toast(translateQuizError(failure.message, text), true);
      if (failure.status === 409) await refresh();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (loading) return <p role="status">{text("Đang tải…")}</p>;
  if (error) return <div className="panel space-y-2 p-5" role="alert"><p>{text(error)}</p>
    <button type="button" className="btn-secondary" onClick={refreshTemplates}>{text("Thử lại")}</button></div>;
  if (!template) return <div className="panel space-y-3 p-5"><InstructorBackLink />
    <h1 className="text-xl font-bold">{text("Không tìm thấy bộ câu hỏi")}</h1></div>;

  return (
    <div className="instructor-authoring mx-auto max-w-6xl">
      <InstructorBackLink />
      <PageHeader title={text("Giao quiz", "Assign quiz")} />
      {validation ? (
        <section className="instructor-compact-panel panel space-y-5 p-5">
          <p className="font-semibold">{template.title}</p>
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">
            {translateQuizError(validation, text)}
          </p>
          <InstructorLink className="btn-secondary" to={quizTemplatePath(template.id, "edit", preferredClassId)}>
            {template.locked ? text("Quay lại đề quiz", "Back to quiz template") : text("Chỉnh sửa bản nháp", "Edit draft")}
          </InstructorLink>
        </section>
      ) : <form onSubmit={deliver}>
        <fieldset className="instructor-compact-panel panel space-y-5 p-5" disabled={busy}>
          <p className="font-semibold">{template.title}</p>
          <label className="block max-w-sm">
            <span className="field-label">{text("Lớp học")}</span>
            <select className="field" value={classroom?.id ?? ""} required onChange={event => {
              setClassId(event.target.value);
              setSelection(null);
            }}>
              <option value="">{text("Chọn lớp học", "Select a classroom")}</option>
              {activeClasses.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {activeClasses.length === 0 && <p role="status" className="text-sm text-portal-muted">
            {text("Hãy tạo lớp học trước khi giao quiz.", "Create a classroom before assigning this quiz.")}
          </p>}
          {classroom && <StudentRecipientPicker students={roster} eligible={eligible} selected={recipients} onChange={setSelection} quiz />}
          <ClassroomWorkSettings values={settings} setValues={setSettings} quiz deadline={deadline} />
          <div className="instructor-action-bar">
            <InstructorLink className="btn-secondary" to={quizTemplatePath(template.id, "edit", preferredClassId)}>
              {text("Quay lại đề quiz", "Back to quiz template")}
            </InstructorLink>
            <button className="btn-primary" type="submit" disabled={!recipients.length || !deadline.canSubmit}>
              <Send size={16} aria-hidden="true" />{busy ? text("Đang lưu…") : text("Xác nhận giao quiz", "Confirm quiz assignment")}
            </button>
          </div>
        </fieldset>
      </form>}
    </div>
  );
}
