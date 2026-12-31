import { mayAssign } from "../workspace/assessmentPolicy";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { useId, useRef, useState } from "react";
import InstructorLink from "../workspace/InstructorLink";
import { BookOpen, Check, Send } from "lucide-react";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import { getLevel } from "../../../shared/curriculum/curriculumCatalog";
import { TopicPicker } from "../../../shared/components/TopicPicker";
import { useClassrooms } from "../workspace/useClassrooms";
import { useClassRoster } from "../workspace/useClassRoster";
import ClassroomWorkSettings from "../workspace/ClassroomWorkSettings";
import StudentRecipientPicker from "../workspace/StudentRecipientPicker";
import { checkCurrentClass, eligibleStudentIds, selectedStudentIds } from "../workspace/studentRecipients";
import { workSettings } from "../workspace/classroomWorkPolicy";
import { pendingDelivery, unresolvedChallengeDelivery } from "./deliveryIntent";
import { useClassroomDeadline } from "../workspace/useClassroomDeadline";

import { startingOrderFieldErrors } from "../../../shared/curriculum/sortOrder.js";
import ChallengeLessonConfig from "./ChallengeLessonConfig";
import { buildChallengeTemplate } from "./challengeTemplate";

const MAX_LESSONS = 25;

export default function ChallengeEditor({ initialClassId, existing, templateMode = false }) {
  const text = useText();
  const toast = useActionToast();
  const { topics, lessonName, classes, activeClasses, instructor, sortPolicies,
    saveAssignmentTemplate, duplicateAssignmentTemplate, deliverAssignment } = useClassrooms();
  const { finish } = useInstructorNavigation();
  const [form, setForm] = useState(
    () =>
      existing ?? {
        classId: initialClassId,
        title: "",
        description: "",
        due: "",
        status: "Draft",
        lessonIds: [],
      },
  );
  const [titleError, setTitleError] = useState("");
  const titleErrorId = useId();
  const [showConfigErrors, setShowConfigErrors] = useState(false);
  const [startingOrderErrors, setStartingOrderErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const deadline = useClassroomDeadline(form, assigning);
  const [selection, setSelection] = useState(null);
  const submitting = useRef(false);
  const savedTemplate = useRef(null);
  const [topicIds, setTopicIds] = useState(() => topics
    .filter((topic) => topic.lessons.some(([id]) => existing?.lessonIds.includes(id)))
    .map((topic) => topic.id));
  const classId = form.classId;
  const { classroom, students: roster, reload } = useClassRoster(classId, assigning, isSubmitting);
  const eligible = eligibleStudentIds(roster);
  const selected = selectedStudentIds(eligible, selection);
  const lessonGroups = topics.filter((topic) => topicIds.includes(topic.id));
  const availableLessonIds = lessonGroups.flatMap((topic) => topic.lessons.map(([id]) => id));
  const selectedLessonIds = new Set(form.lessonIds);
  const allSelected = availableLessonIds.every((id) => selectedLessonIds.has(id));
  const readOnly = !templateMode || Boolean(existing?.locked);
  const canEnterContent = templateMode || Boolean(classroom);
  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    if (field === "title") setTitleError("");
    if (field === "lessonConfigs" && Object.keys(startingOrderErrors).length) {
      setStartingOrderErrors(previous => Object.fromEntries(Object.entries(previous).filter(([id]) =>
        value[id] && value[id].input === form.lessonConfigs?.[id]?.input &&
        value[id].sortOrder === form.lessonConfigs?.[id]?.sortOrder)));
    }
  }
  function selectTopics(ids) {
    setTopicIds(ids);
    const allowed = new Set(topics.filter((topic) => ids.includes(topic.id))
      .flatMap((topic) => topic.lessons.map(([id]) => id)));
    setForm((previous) => ({ ...previous, lessonIds: previous.lessonIds.filter((id) => allowed.has(id)) }));
  }
  function templateValues() {
    setTitleError(form.title.trim() ? "" : "Hãy nhập tên bộ thử thách.");
    setShowConfigErrors(true);
    return buildChallengeTemplate(form, sortPolicies);
  }

  function openAssignment() {
    try {
      if (templateValues()) setAssigning(true);
    } catch (failure) {
      toast(failure.message, true);
    }
  }

  async function save(event, deliver = false) {
    event.preventDefault();
    if (readOnly || submitting.current || (deliver && (!mayAssign(classroom) || !selected.length || !deadline.validate()))) return;
    submitting.current = true;
    setIsSubmitting(true);
    let intent;
    try {
      const values = templateValues();
      if (!values) return;
      if (deliver) await checkCurrentClass(classId, roster, text);
      const fingerprint = JSON.stringify(values);
      if (savedTemplate.current?.fingerprint !== fingerprint) {
        const template = await saveAssignmentTemplate(values, savedTemplate.current?.id ?? existing?.id);
        savedTemplate.current = { id: template.id, fingerprint };
      }
      if (!deliver) {
        finish({ message: text("Đã lưu bản nháp.", "Draft saved.") });
        return;
      }
      const delivery = { assignmentTemplateId: savedTemplate.current.id, due: form.due,
        ...workSettings(form), recipientUserIds: selected };
      const pending = unresolvedChallengeDelivery(window.sessionStorage, instructor.id, classId, delivery.assignmentTemplateId);
      if (pending) {
        finish({ to: `/instructor/classes/${classId}/assign?${new URLSearchParams({ template: delivery.assignmentTemplateId })}`,
          message: text("Hãy kiểm tra lần giao trước.", "Review the previous delivery.") });
        return;
      }
      intent = pendingDelivery(window.sessionStorage, instructor.id, classId, delivery);
      const assignment = await deliverAssignment(classId, { ...delivery, deliveryRequestId: intent.id });
      intent.acknowledge();
      const recipientLabel = assignment.recipientCount === 1 ? "student" : "students";
      finish({
        to: `/instructor/classes/${classId}?tab=assignments`,
        message: text(`Đã giao bộ thử thách cho ${assignment.recipientCount} sinh viên.`,
          `Challenge set assigned to ${assignment.recipientCount} ${recipientLabel}.`),
      });
    } catch (failure) {
      if ([400, 404, 409].includes(failure.status)) intent?.acknowledge();
      if (deliver && deadline.showServerError(failure.fields)) return;
      const orderErrors = startingOrderFieldErrors(failure.fields);
      if (Object.keys(orderErrors).length) {
        setStartingOrderErrors(orderErrors);
        setAssigning(false);
        await reload();
      }
      if (failure.fields?.title) {
        setTitleError(failure.fields.title);
        setAssigning(false);
      }
      toast(failure.fields?.title ?? failure.message, true);
      if (deliver && !Object.keys(orderErrors).length && (failure.status === 400 || failure.status === 409)) await reload();
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }
  async function duplicate() {
    setIsSubmitting(true);
    try {
      const template = await duplicateAssignmentTemplate(existing.id);
      finish({
        to: `/instructor/challenges?assignmentTemplateId=${encodeURIComponent(template.id)}`,
        message: text("Đã nhân bản bộ thử thách.", "Challenge set duplicated."),
      });
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setIsSubmitting(false);
    }
  }
  if (assigning) {
    return (
      <div className="instructor-authoring mx-auto max-w-6xl">
        <PageHeader title={text("Chọn sinh viên", "Select students")} />
        <form onSubmit={(event) => void save(event, true)}>
          <fieldset className="instructor-compact-panel panel space-y-5 p-5" disabled={isSubmitting}>
            <p className="font-semibold">{form.title}</p>
            <label>
              <span className="field-label">{text("Lớp học", "Classroom")}</span>
              <select className="field" required value={classId ?? ""} onChange={(event) => {
                update("classId", event.target.value);
                setSelection(null);
              }}>
                <option value="">{text("Chọn lớp học", "Select a classroom")}</option>
                {activeClasses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            {mayAssign(classroom) && (
              <StudentRecipientPicker students={roster} eligible={eligible} selected={selected} followRoster={selection === null} onChange={setSelection} />
            )}
            <ClassroomWorkSettings values={form} setValues={setForm} required deadline={deadline} />
            <div className="instructor-action-bar">
              <button type="button" className="btn-secondary" onClick={() => setAssigning(false)}>
                {text("Quay lại nội dung", "Back to challenge editor")}
              </button>
              <button type="submit" className="btn-primary" disabled={!selected.length || !mayAssign(classroom) || !deadline.canSubmit}>
                <Send size={16} aria-hidden="true" />{isSubmitting ? text("Đang lưu…") : text("Xác nhận giao thử thách", "Assign challenge set")}
              </button>
            </div>
          </fieldset>
        </form>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-6xl">
      <InstructorBackLink />
      <PageHeader
        title={
          readOnly && existing
            ? text("Chi tiết bộ thử thách")
            : existing
              ? text("Chỉnh sửa bản nháp")
              : text("Tạo bộ thử thách")
        }
      >
        {templateMode && existing?.locked && (
          <button type="button" className="btn-primary" onClick={duplicate} disabled={isSubmitting}>
            {text("Nhân bản đề", "Duplicate template")}
          </button>
        )}
      </PageHeader>
      {!templateMode && !classes.length && (
        <p className="panel mb-6 p-6 text-sm">
          {text("Bạn cần")}{" "}
          <InstructorLink
            to="/instructor/classes/new"

            className="font-semibold text-portal-purple-strong"
          >
            {text("tạo lớp học")}
          </InstructorLink>{" "}
          {text("trước khi giao bài.")}
        </p>
      )}
      {classId && !classroom && classes.length > 0 && (
        <p
          role="alert"
          className="mb-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800"
        >
          {text("Lớp không tồn tại trong danh sách bạn phụ trách. Hãy chọn một lớp khác.")}
        </p>
      )}
      <form onSubmit={save} className="challenge-editor-layout">
        <section className="panel space-y-5 p-6">
          <h2 className="font-bold text-slate-900">{text("Thông tin bộ bài")}</h2>
          {!templateMode && <label className="block">
            <span className="field-label">{text("Lớp nhận bài")}</span>
            <select
              className="field"
              value={classId}
              disabled={Boolean(existing) || isSubmitting}
              required
              onChange={e => {
                setForm(previous => ({ ...previous, classId: e.target.value, lessonIds: [], lessonConfigs: {} }));
                setTopicIds([]);
              }}
            >
              <option value="" disabled>
                {text("Chọn lớp")}
              </option>
              {!classroom && classId && (
                <option value={classId}>{text("Lớp không khả dụng")}</option>
              )}
              {classes.map((item) => (
                <option key={item.id} value={item.id} disabled={!mayAssign(item)}>
                  {item.name}{item.archivedAt ? text(" (Đã lưu trữ)") : ""}
                </option>
              ))}
            </select>
          </label>}
          {classroom && (
            <p className="rounded-lg bg-portal-lavender p-3 text-xs text-portal-ink">
              {text(getLevel(classroom.level)?.label ?? classroom.level)}
            </p>
          )}
          <fieldset disabled={readOnly || isSubmitting} className="space-y-5">
            <label className="block">
              <span className="field-label">{text("Tên bộ thử thách *")}</span>
              <input
                className="field"
                required
                maxLength={100}
                value={form.title}
                aria-invalid={Boolean(titleError)}
                aria-describedby={titleError ? titleErrorId : undefined}
                onChange={(e) => update("title", e.target.value)}
                placeholder={text("VD: Luyện tập Sorting — Tuần 1")}
              />
              {titleError && <span id={titleErrorId} role="alert" className="mt-1 block text-sm text-red-700">{text(titleError)}</span>}
            </label>
            <label className="block">
              <span className="field-label">{text("Hướng dẫn cho sinh viên")}</span>
              <textarea
                rows={3}
                className="field"
                maxLength={1000}
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
              />
            </label>
            {!templateMode && <ClassroomWorkSettings values={form} setValues={setForm} disabled={readOnly} required />}
          </fieldset>
          {readOnly && (
            <p className="text-xs leading-5 text-slate-500">
              {templateMode ? text("Đề đã được giao. Nhân bản để sửa nội dung.", "This template has been assigned. Duplicate it to make changes.")
                : existing?.status === "Canceled" ? text("Bộ thử thách đã hủy.", "Challenge set canceled.")
                : existing?.archivedAt ? text("Bộ thử thách đã lưu trữ.")
                : classroom?.archivedAt ? text("Lớp học đã lưu trữ.")
                  : existing?.status === "Closed" ? text("Bộ thử thách đã đóng.")
                    : text("Bộ bài đã công bố. Không thể chỉnh sửa nội dung.")}
            </p>
          )}
          {!readOnly && (
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn-secondary" disabled={!form.lessonIds.length || isSubmitting}>
                <Check size={17} />{isSubmitting ? text("Đang lưu…") : text("Lưu bản nháp", "Save draft")}
              </button>
              <button type="button" className="btn-primary" disabled={!form.lessonIds.length || isSubmitting} onClick={openAssignment}>
                <Send size={16} />{text("Giao cho lớp", "Assign to class")}
              </button>
              <InstructorBackLink plain className="btn-secondary">{text("Hủy", "Cancel")}</InstructorBackLink>
            </div>
          )}
        </section>
        <section className="panel p-6">
          <div className="mb-5">
            <TopicPicker topics={readOnly ? lessonGroups : topics} value={topicIds} onChange={selectTopics}
              disabled={!canEnterContent || readOnly || isSubmitting} />
          </div>
          <h2 className="instructor-section-title instructor-lesson-heading">
            <BookOpen size={19} />
            {readOnly ? text("Thuật toán đã chọn", "Selected algorithms") : text("Chọn thuật toán", "Select algorithms")}{" "}
            <span className="ml-auto text-xs font-normal text-slate-500">
              {form.lessonIds.length}/{MAX_LESSONS} {text(" đã chọn")}
            </span>
          </h2>
          {!readOnly && availableLessonIds.length > 0 && availableLessonIds.length <= MAX_LESSONS && (
            <button disabled={isSubmitting} type="button" className="instructor-touch-link mb-3 inline-flex text-sm font-semibold text-portal-purple-strong"
              onClick={() => update("lessonIds", allSelected ? [] : availableLessonIds)}>
              {allSelected ? text("Bỏ chọn tất cả") : text("Chọn tất cả bài")}
            </button>
          )}
          <fieldset disabled={readOnly || isSubmitting} className="space-y-4">
            {lessonGroups.map((topic) => (
              <fieldset key={topic.id} className="space-y-2">
                <legend className="mb-2 text-sm font-bold">{text(topic.label)}</legend>
                {topic.lessons.filter(([id]) => !readOnly || selectedLessonIds.has(id)).map(([id, name]) => (
                  <label
                    key={id}
                    className={`instructor-pick flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm ${selectedLessonIds.has(id) ? "border-portal-line-strong bg-portal-lavender/60 text-portal-ink" : "border-slate-100 text-slate-600"}`}
                  >
                    <input
                      className="h-4 w-4 accent-portal-purple"
                      type="checkbox"
                      checked={selectedLessonIds.has(id)}
                      disabled={!selectedLessonIds.has(id) && selectedLessonIds.size >= MAX_LESSONS}
                      onChange={() => update(
                        "lessonIds",
                        selectedLessonIds.has(id) ? form.lessonIds.filter((value) => value !== id) : [...form.lessonIds, id],
                      )}
                    />
                    {text(name)}
                  </label>
                ))}
              </fieldset>
            ))}
          </fieldset>
          {form.lessonIds.map((id) => (
            <ChallengeLessonConfig key={id} id={id} name={lessonName(id)} config={form.lessonConfigs?.[id] ?? {}}
              sortPolicy={sortPolicies?.[id]} startingOrderError={startingOrderErrors[id]}
              showErrors={showConfigErrors} delivered={!templateMode} disabled={readOnly || isSubmitting}
              onInvalid={() => setShowConfigErrors(true)}
              onChange={(config) => {
                const next = { ...form.lessonConfigs };
                if (config) next[id] = config;
                else delete next[id];
                update("lessonConfigs", next);
              }} />
          ))}
          {!lessonGroups.length && (
            <p className="py-6 text-center text-sm text-slate-400">
              {text("Chọn cấu trúc dữ liệu để xem các thuật toán.", "Select data structures to see their algorithms.")}
            </p>
          )}
        </section>
      </form>
    </div>
  );
}
