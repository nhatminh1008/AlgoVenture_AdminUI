import { mayAssign } from "../workspace/assessmentPolicy";
import { useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Send } from "lucide-react";
import { useAuth } from "../../../auth/useAuth";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { pendingDelivery, unresolvedQuizDelivery } from "../assignments/deliveryIntent";
import ClassroomWorkSettings from "../workspace/ClassroomWorkSettings";
import { workSettings } from "../workspace/classroomWorkPolicy";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { PageHeader } from "../workspace/PageHeader";
import StudentRecipientPicker from "../workspace/StudentRecipientPicker";
import { checkCurrentClass, eligibleStudentIds, selectedStudentIds } from "../workspace/studentRecipients";
import { useClassrooms } from "../workspace/useClassrooms";
import { useClassRoster } from "../workspace/useClassRoster";
import { useClassroomDeadline } from "../workspace/useClassroomDeadline";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { getQuizTemplates, quizTemplatePath } from "./quizTemplateService";
import { translateQuizError, validateQuizTemplate } from "./quizValidation";

export default function QuizTemplateDeliveryPage() {
  const { templateId } = useParams();
  return <QuizDelivery key={templateId} templateId={templateId} />;
}

function QuizDelivery({ templateId }) {
  const { params, set } = useInstructorParams();
  const classId = params.get("classId") ?? "";
  const templates = useApiDataWithErrorToast(getQuizTemplates, []);
  const [settings, setSettings] = useState({ due: "" });
  // A room switch resets its recipients and recovers its own pending request.
  // The template and the instructor's chosen deadline survive the switch.
  return <QuizDeliveryForm key={classId} classId={classId} selectClass={room => set("classId", room)}
    templateId={templateId} templates={templates} settings={settings} setSettings={setSettings} />;
}

function QuizDeliveryForm({ templateId, classId, selectClass, templates, settings, setSettings }) {
  const text = useText();
  const toast = useActionToast();
  const { user } = useAuth();
  const { activeClasses, deliverQuizTemplate } = useClassrooms();
  const { finish } = useInstructorNavigation();
  const { data, loading, error, refresh: refreshTemplates } = templates;
  const template = data.find(item => item.id === templateId);
  const [selection, setSelection] = useState(null);
  function readPending(room) {
    if (!room || !user?.id) return null;
    try {
      return unresolvedQuizDelivery(window.sessionStorage, user.id, room, templateId);
    } catch {
      // Browsers may disable storage. The required write still runs before any POST.
      return null;
    }
  }
  const [pending, setPending] = useState(() => readPending(classId));
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const { classroom: current, students: roster, reload } = useClassRoster(classId, Boolean(classId), busy);
  const classroom = mayAssign(current) ? current : undefined;
  const eligible = eligibleStudentIds(roster);
  const recipients = selectedStudentIds(eligible, selection);
  const validation = template ? validateQuizTemplate(template) : "";
  const deadline = useClassroomDeadline(settings, Boolean(template && !validation));

  function startNewDelivery() {
    if (!window.confirm(text(
      "Quiz trước có thể đã được giao. Bỏ yêu cầu đang chờ và tạo lần giao mới có thể khiến sinh viên nhận hai quiz. Tiếp tục?",
      "The previous quiz may already have been assigned. Starting over could assign a second quiz. Continue?",
    ))) return;
    pending.acknowledge();
    setPending(readPending(classId));
  }

  async function deliver(event) {
    event.preventDefault();
    if (!user?.id || !template || validation || !classroom || submitting.current) return;
    if (!pending && (!recipients.length || !deadline.validate())) return;
    submitting.current = true;
    setBusy(true);
    let intent;
    try {
      const values = pending?.values ?? { quizTemplateId: template.id, due: settings.due, ...workSettings(settings),
        ...(settings.durationMinutes ? { durationMinutes: Number(settings.durationMinutes) } : {}),
        recipientUserIds: [...recipients].sort() };
      if (!pending) await checkCurrentClass(classId, roster, text);
      intent = pending ?? pendingDelivery(window.sessionStorage, user.id, classId, values);
      const quiz = await deliverQuizTemplate(classId, { ...values, deliveryRequestId: intent.id });
      intent.acknowledge();
      setPending(null);
      finish({ to: `/instructor/classes/${classId}/quizzes/${quiz.id}`,
        message: text(`Đã giao quiz cho ${quiz.recipientCount} sinh viên.`,
          `Quiz assigned to ${quiz.recipientCount} ${quiz.recipientCount === 1 ? "student" : "students"}.`) });
    } catch (failure) {
      if (intent) {
        if ([400, 404, 409].includes(failure.status)) intent.acknowledge();
        setPending(readPending(classId));
      }
      if (!pending && deadline.showServerError(failure.fields)) return;
      toast(translateQuizError(failure.message, text), true);
      if (failure.status === 409) await reload();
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
          <InstructorLink className="btn-secondary" to={quizTemplatePath(template.id, "edit", classId)}>
            {template.locked ? text("Quay lại đề quiz", "Back to quiz template") : text("Chỉnh sửa bản nháp", "Edit draft")}
          </InstructorLink>
        </section>
      ) : <form onSubmit={deliver}>
        <fieldset className="instructor-compact-panel panel space-y-5 p-5" disabled={busy}>
          <p className="font-semibold">{template.title}</p>
          <label className="block max-w-sm">
            <span className="field-label">{text("Lớp học")}</span>
            <select className="field" value={classroom?.id ?? ""} required onChange={event => selectClass(event.target.value)}>
              <option value="">{text("Chọn lớp học", "Select a classroom")}</option>
              {activeClasses.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {activeClasses.length === 0 && <p role="status" className="text-sm text-portal-muted">
            {text("Hãy tạo lớp học trước khi giao quiz.", "Create a classroom before assigning this quiz.")}
          </p>}
          {pending ? <div className="space-y-3">
            <p role="alert">{text(
              "Lần giao trước chưa được xác nhận. Thử lại với đúng danh sách và hạn đã gửi để tránh giao trùng.",
              "The previous delivery is unconfirmed. Retry with the original recipients and deadline to avoid duplicates.",
            )}</p>
            <p>{text("Sinh viên", "Students")}: {pending.values.recipientUserIds.length} · {pending.values.due
              ? [pending.values.due, pending.values.dueTime, "(UTC+7)"].filter(Boolean).join(" ")
              : text("Chưa đặt hạn", "No due date")}
              {pending.values.durationMinutes && ` · ${pending.values.durationMinutes} ${text("phút", "min")}`}</p>
            <div className="instructor-action-bar">
              <button type="button" className="btn-secondary" onClick={startNewDelivery}>{text("Giao lần mới", "Start new delivery")}</button>
              <button type="submit" className="btn-primary">{text("Thử lại yêu cầu cũ", "Retry original delivery")}</button>
            </div>
          </div> : <>
            {classroom && <StudentRecipientPicker students={roster} eligible={eligible} selected={recipients} followRoster={selection === null} onChange={setSelection} quiz />}
            <ClassroomWorkSettings values={settings} setValues={setSettings} quiz required deadline={deadline} />
            <div className="instructor-action-bar">
              <InstructorLink className="btn-secondary" to={quizTemplatePath(template.id, "edit", classId)}>
                {text("Quay lại đề quiz", "Back to quiz template")}
              </InstructorLink>
              <button className="btn-primary" type="submit" disabled={!recipients.length || !deadline.canSubmit}>
                <Send size={16} aria-hidden="true" />{busy ? text("Đang lưu…") : text("Xác nhận giao quiz", "Confirm quiz assignment")}
              </button>
            </div>
          </>}
        </fieldset>
      </form>}
    </div>
  );
}
