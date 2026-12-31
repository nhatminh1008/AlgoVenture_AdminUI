import { mayAssign } from "../workspace/assessmentPolicy";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Send } from "lucide-react";
import { useAuth } from "../../../auth/useAuth";
import { useText } from "../../../preferences/preferencesContext";
import TemplateTable from "../workspace/TemplateTable";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import { useClassrooms } from "../workspace/useClassrooms";
import { useClassRoster } from "../workspace/useClassRoster";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { pendingDelivery, unresolvedChallengeDelivery } from "./deliveryIntent";
import ClassroomWorkSettings from "../workspace/ClassroomWorkSettings";
import { workSettings } from "../workspace/classroomWorkPolicy";
import StudentRecipientPicker from "../workspace/StudentRecipientPicker";
import { checkCurrentClass, eligibleStudentIds, selectedStudentIds } from "../workspace/studentRecipients";
import { startingOrderFieldErrors } from "../../../shared/curriculum/sortOrder";
import { useClassroomDeadline } from "../workspace/useClassroomDeadline";

export default function AssignChallengePage() {
  const { classId } = useParams();
  return <ChallengeDelivery key={classId} classroomId={classId} />;
}

function ChallengeDelivery({ classroomId }) {
  const text = useText();
  const toast = useActionToast();
  const { user } = useAuth();
  const { assignmentTemplates, lessonName, deliverAssignment } = useClassrooms();
  const { open, finish } = useInstructorNavigation();
  const controls = useInstructorParams("page");
  const stepTemplate = controls.params.get("template");
  const [selectedTemplate, setSelectedTemplate] = useState(stepTemplate ?? "");
  const assignmentTemplateId = stepTemplate ?? selectedTemplate;
  const [recipientUserIds, setRecipientUserIds] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [settings, setSettings] = useState({ due: "" });
  const due = settings.due;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderErrors, setOrderErrors] = useState({});
  const submitting = useRef(false);
  const stepStart = useRef(null);
  const selected = assignmentTemplates.find((item) => item.id === assignmentTemplateId);
  const showRecipients = Boolean(stepTemplate && selected);
  const { classroom, students: roster, reload } = useClassRoster(classroomId, showRecipients, isSubmitting);
  const deadline = useClassroomDeadline(settings, showRecipients);
  // A new delivery is independent. Supplements use the existing assessment's recipients.
  const eligibleIds = eligibleStudentIds(roster);
  const selectedUserIds = selectedStudentIds(eligibleIds, recipientUserIds);

  useEffect(() => {
    stepStart.current?.focus({ preventScroll: true });
  }, [stepTemplate]);

  const columns = [
    {
      key: "name", title: text("Tên bộ thử thách"), layout: "primary",
      render: (template) => (
        <label className="instructor-pick flex cursor-pointer items-center gap-3">
          <input type="radio" name="assignmentTemplateId" checked={assignmentTemplateId === template.id}
            onChange={() => setSelectedTemplate(template.id)} />
          <span className="wrap-anywhere">{template.title}</span>
        </label>
      ),
    },
    {
      key: "lessons", title: text("Nội dung"), layout: "wide", className: "max-w-sm text-xs text-portal-muted",
      render: (template) => template.algorithmIds.map(lessonName).join(", "),
    },
  ];

  function next() {
    setOrderErrors({});
    setRecipientUserIds(null);
    const params = new URLSearchParams(controls.params);
    params.set("template", assignmentTemplateId);
    open(`/instructor/classes/${classroomId}/assign?${params}`);
  }

  let pending = null;
  if (showRecipients && user?.id) {
    try {
      pending = unresolvedChallengeDelivery(window.sessionStorage, user.id, classroomId, assignmentTemplateId);
    } catch {
      // The required write before a POST reports storage errors.
    }
  }

  function startNew() {
    if (!window.confirm(text("Đợt trước có thể đã được giao. Bỏ yêu cầu cũ và tạo đợt mới?",
      "The earlier delivery may already exist. Discard that request and start a new one?"))) return;
    pending.acknowledge();
    setAttempt(count => count + 1);
  }

  async function deliver(event) {
    event.preventDefault();
    if (!user?.id || !selected || !mayAssign(classroom) || submitting.current || (!pending && (!selectedUserIds.length || !deadline.validate()))) return;
    const values = pending?.values ?? { assignmentTemplateId, due, ...workSettings(settings), recipientUserIds: [...selectedUserIds].sort() };
    submitting.current = true;
    setIsSubmitting(true);
    let intent;
    try {
      setOrderErrors({});
      if (!pending) await checkCurrentClass(classroomId, roster, text);
      intent = pending ?? pendingDelivery(window.sessionStorage, user.id, classroomId, values);
      const assignment = await deliverAssignment(classroomId, { ...values, deliveryRequestId: intent.id });
      intent.acknowledge();
      const message = text("Đã giao bộ thử thách cho", "Challenge set assigned to") + " "
        + assignment.recipientCount + " " + text("sinh viên", assignment.recipientCount === 1 ? "student" : "students") + ".";
      finish({ message, levels: 2 });
    } catch (failure) {
      if ([400, 404, 409].includes(failure.status)) intent?.acknowledge();
      if (!pending && deadline.showServerError(failure.fields)) return;
      setOrderErrors(startingOrderFieldErrors(failure.fields));
      toast(failure.message, true);
      if (failure.status === 400 || failure.status === 409)
        await reload();
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  if (!mayAssign(classroom)) {
    return (
      <div className="panel p-8">
        <InstructorBackLink />
        <h1 className="text-xl font-bold">{text(classroom ? "Lớp học không còn nhận bài mới." : "Không tìm thấy lớp học")}</h1>
      </div>
    );
  }

  return (
    <div className="instructor-authoring mx-auto max-w-6xl" ref={stepStart} tabIndex={-1}>
      <InstructorBackLink>{stepTemplate ? text("Quay lại chọn đề", "Back to template selection") : classroom.name}</InstructorBackLink>
      <PageHeader title={showRecipients ? text("Chọn sinh viên", "Select students") : text("Giao thử thách")} />
      {stepTemplate && !selected ? (
        <p role="alert" className="panel p-5">{text("Không tìm thấy bộ thử thách")}</p>
      ) : showRecipients ? (
        <form key={attempt} onSubmit={deliver}>
          <fieldset className="instructor-compact-panel panel space-y-5 p-5" disabled={isSubmitting}>
            <p className="font-semibold">{selected.title} · {classroom.name}</p>
            {Object.keys(orderErrors).length > 0 && (
              <div role="alert" className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
                {Object.entries(orderErrors).map(([id, message]) => (
                  <p key={id}><strong>{lessonName(id)}</strong> · {text(message)}</p>
                ))}
                <InstructorLink to={`/instructor/challenges?assignmentTemplateId=${encodeURIComponent(assignmentTemplateId)}`}
                  className="btn-secondary">{text("Mở bộ thử thách", "Open challenge set")}</InstructorLink>
              </div>
            )}
            {pending ? <div className="space-y-3">
              <p role="alert">{text("Lần giao trước chưa được xác nhận. Hãy thử lại yêu cầu cũ để tránh giao trùng.",
                "The last delivery was not confirmed. Retry the original request to avoid duplicates.")}</p>
              <p>{pending.values.recipientUserIds.length} {text("sinh viên", "students")} · {pending.values.due} {pending.values.dueTime} (UTC+7)</p>
              <div className="instructor-action-bar">
                <button type="button" className="btn-secondary" onClick={startNew}>{text("Giao lần mới", "Start new delivery")}</button>
                <button type="submit" className="btn-primary">{text("Thử lại yêu cầu cũ", "Retry original delivery")}</button>
              </div>
            </div> : <>
            <p className="text-sm text-portal-muted">{text("Đây là đợt giao mới. Để thêm sinh viên vào đợt cũ, chọn Quản lý bài rồi Giao bổ sung.",
              "This creates a new assessment. To add recipients to an existing one, use Manage work and Add recipients.")}</p>
            <StudentRecipientPicker students={roster} eligible={eligibleIds}
              selected={selectedUserIds} followRoster={recipientUserIds === null} onChange={setRecipientUserIds} />
            <ClassroomWorkSettings values={settings} setValues={setSettings} required deadline={deadline} />
            <div className="instructor-action-bar">
              <InstructorBackLink plain className="btn-secondary">{text("Hủy", "Cancel")}</InstructorBackLink>
              <button className="btn-primary" type="submit" disabled={!selectedUserIds.length || !deadline.canSubmit}>
                <Send size={16} aria-hidden="true" />{isSubmitting ? text("Đang lưu…") : text("Giao cho lớp")}
              </button>
            </div>
            </>}
          </fieldset>
        </form>
      ) : (
        <section className="panel overflow-hidden" aria-label={text("Chọn bộ thử thách", "Select a challenge set")}>
          <TemplateTable choosing label={text("Chọn bộ thử thách", "Select a challenge set")}
            templates={assignmentTemplates} columns={columns} />
          <div className="instructor-action-bar flex justify-end border-t border-slate-200 p-5">
            <InstructorBackLink plain className="btn-secondary">{text("Hủy", "Cancel")}</InstructorBackLink>
            <button type="button" className="btn-primary" disabled={!selected} onClick={next}>{text("Chọn sinh viên", "Select students")}</button>
          </div>
        </section>
      )}
    </div>
  );
}
