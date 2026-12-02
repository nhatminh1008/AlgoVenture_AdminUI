import { useActionToast } from "../../../shared/components/useActionToast";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Send } from "lucide-react";
import { useAuth } from "../../../auth/useAuth";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { usePagination } from "../../../shared/hooks/usePagination";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import { useClassrooms } from "../workspace/useClassrooms";
import InstructorLink from "../workspace/InstructorLink";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { getDeliveredRecipientIds } from "../workspace/instructorWorkspaceService";
import { pendingDelivery } from "./deliveryIntent";
import ClassroomWorkSettings from "../workspace/ClassroomWorkSettings";
import { workSettings } from "../workspace/classroomWorkPolicy";
import StudentRecipientPicker from "../workspace/StudentRecipientPicker";
import { eligibleStudentIds, selectedStudentIds } from "../workspace/studentRecipients";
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
  const { classes, students, assignmentTemplates, lessonName, deliverAssignment, refresh } = useClassrooms();
  const classroom = classes.find((item) => item.id === classroomId);
  const roster = students.filter((student) => student.classId === classroomId);
  const { open, finish } = useInstructorNavigation();
  const controls = useInstructorParams("page");
  const stepTemplate = controls.params.get("template");
  const [selectedTemplate, setSelectedTemplate] = useState(stepTemplate ?? "");
  const assignmentTemplateId = stepTemplate ?? selectedTemplate;
  const [recipientUserIds, setRecipientUserIds] = useState(null);
  const [settings, setSettings] = useState({ due: "" });
  const due = settings.due;
  const query = controls.params.get("q") ?? "";
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderErrors, setOrderErrors] = useState({});
  const submitting = useRef(false);
  const stepStart = useRef(null);
  const selected = assignmentTemplates.find((item) => item.id === assignmentTemplateId);
  const search = query.trim().toLocaleLowerCase("vi");
  const matchingTemplates = assignmentTemplates.filter((item) => item.title.toLocaleLowerCase("vi").includes(search));
  const pagination = usePagination(matchingTemplates, search, controls);
  const showRecipients = Boolean(stepTemplate && selected);
  const deadline = useClassroomDeadline(settings, showRecipients);
  const loadRecipients = useCallback(
    () => showRecipients ? getDeliveredRecipientIds(classroomId, stepTemplate) : null,
    [classroomId, showRecipients, stepTemplate],
  );
  const recipients = useApiDataWithErrorToast(loadRecipients, null);
  const recipientsReady = !recipients.loading && !recipients.error && Array.isArray(recipients.data);
  const eligibleIds = recipientsReady ? eligibleStudentIds(roster, recipients.data) : [];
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

  async function deliver(event) {
    event.preventDefault();
    if (!user?.id || !selected || !classroom || classroom.archivedAt || !selectedUserIds.length || submitting.current || !deadline.validate()) return;
    const values = { assignmentTemplateId, due, ...workSettings(settings), recipientUserIds: [...selectedUserIds].sort() };
    setRecipientUserIds(selectedUserIds);
    submitting.current = true;
    setIsSubmitting(true);
    try {
      setOrderErrors({});
      const intent = pendingDelivery(window.sessionStorage, user.id, classroomId, values);
      const assignment = await deliverAssignment(classroomId, { ...values, deliveryRequestId: intent.id });
      intent.acknowledge();
      const message = text("Đã giao bộ thử thách cho", "Challenge set assigned to") + " "
        + assignment.recipientCount + " " + text("sinh viên", assignment.recipientCount === 1 ? "student" : "students") + ".";
      finish({ message, levels: 2 });
    } catch (failure) {
      if (deadline.showServerError(failure.fields)) return;
      setOrderErrors(startingOrderFieldErrors(failure.fields));
      toast(failure.message, true);
      if (failure.status === 400 || failure.status === 409)
        await Promise.all([recipients.refresh(), refresh()]);
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  if (!classroom || classroom.archivedAt) {
    return (
      <div className="panel p-8">
        <InstructorBackLink />
        <h1 className="text-xl font-bold">{text(classroom ? "Lớp học đã lưu trữ." : "Không tìm thấy lớp học")}</h1>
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
        <form onSubmit={deliver}>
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
            {recipients.loading && <p role="status">{text("Đang tải danh sách người đã nhận…", "Loading delivery recipients…")}</p>}
            {recipients.error && !recipients.loading && (
              <div role="alert" className="space-y-2">
                <p>{text(recipients.error)}</p>
                <button type="button" className="btn-secondary" onClick={recipients.refresh}>{text("Thử lại")}</button>
              </div>
            )}
            {recipientsReady && (
              <StudentRecipientPicker students={roster} eligible={eligibleIds}
                selected={selectedUserIds} onChange={setRecipientUserIds} />
            )}
            <ClassroomWorkSettings values={settings} setValues={setSettings} required deadline={deadline} />
            <div className="instructor-action-bar">
              <InstructorBackLink plain className="btn-secondary">{text("Hủy", "Cancel")}</InstructorBackLink>
              <button className="btn-primary" type="submit" disabled={!selectedUserIds.length || !deadline.canSubmit}>
                <Send size={16} aria-hidden="true" />{isSubmitting ? text("Đang lưu…") : text("Giao cho lớp")}
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <section className="panel overflow-hidden" aria-label={text("Chọn bộ thử thách", "Select a challenge set")}>
          <div className="instructor-compact-panel flex flex-wrap items-center justify-between gap-3 p-5">
            <h2 className="font-semibold">{text("Chọn bộ thử thách", "Select a challenge set")}</h2>
            <input className="field sm:max-w-xs" type="search" value={query}
              aria-label={text("Tìm bộ thử thách")} placeholder={text("Tìm bộ thử thách")}
              onChange={(event) => controls.set("q", event.target.value, true)} />
          </div>
          {matchingTemplates.length ? (
            <RecordTable label={text("Chọn bộ thử thách", "Select a challenge set")} columns={columns} rows={pagination.items} />
          ) : (
            <div className="px-5 pb-5">
              <p className="text-sm text-portal-muted">{text(search ? "Không tìm thấy bộ thử thách phù hợp" : "Chưa có bộ thử thách")}</p>
              {!assignmentTemplates.length && <InstructorLink to="/instructor/challenges" className="btn-secondary mt-3">{text("Bộ thử thách")}</InstructorLink>}
            </div>
          )}
          <Pagination pagination={pagination} />
          <div className="instructor-action-bar flex justify-end border-t border-slate-200 p-5">
            <InstructorBackLink plain className="btn-secondary">{text("Hủy", "Cancel")}</InstructorBackLink>
            <button type="button" className="btn-primary" disabled={!selected} onClick={next}>{text("Chọn sinh viên", "Select students")}</button>
          </div>
        </section>
      )}
    </div>
  );
}
