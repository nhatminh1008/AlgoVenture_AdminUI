import { useRef, useState } from "react";
import AdminDetailsDialog from "../../admin/AdminDetailsDialog";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { getQuizTemplates } from "../quizzes/quizTemplateService";
import { validateQuizTemplate } from "../quizzes/quizValidation";
import { useClassrooms } from "../workspace/useClassrooms";
import { actionStudents, answerAction, isRecovery, needsReason, needsStudents, overlapsReplacement, studentResult, workPath, workPayload } from "../workspace/assessmentPolicy";
import { loadGradebook, performWorkAction } from "../workspace/assessmentService";
import {
  actionSnapshot, canSetIncident, incidentStatuses, missingPrerequisite, pendingIncident, publicationRisks, recoveryGroups, requiredDeadlineAt, sameQuizContent,
} from "../workspace/recoveryPolicy";
import ClassroomWorkSettings from "../workspace/ClassroomWorkSettings";
import InstructorLink from "../workspace/InstructorLink";
import StudentRecipientPicker from "../workspace/StudentRecipientPicker";
import { useClassroomDeadline } from "../workspace/useClassroomDeadline";
import { dueLabel } from "../workspace/classroomWorkPolicy";
import { checkCurrentClass, selectedStudentIds } from "../workspace/studentRecipients";
import { useReportDeadline } from "./reportTime";
import { ImpactSummary, IncidentStages, IncidentTransition, RecoveryScope, ReplacementStages } from "./RecoveryControls";

const explanations = {
  incident: ["Chỉ xử lý sự cố hệ thống ảnh hưởng đến kết quả của người nhận bài.", "Use only for system issues affecting recipients’ results."],
  close: ["Dừng quyền làm và lượt nâng điểm. Giữ kết quả hợp lệ. Lý do sẽ gửi đến người nhận bài.",
    "End access and improvement attempts. Keep valid results. Recipients will receive the reason."],
  cancel: ["Hủy cả bài gốc và mọi đợt bù liên kết. Dừng các lượt mà không tự nộp. Ghi 0 trong lịch sử, loại bài khỏi trung bình và tiến độ chung. Lý do sẽ gửi đến người nhận.",
    "Cancel this work and all linked makeups. Stop attempts without submission. Record zero in history and exclude this work from averages and progress. Recipients will receive the reason."],
  cancelMakeup: ["Chỉ hủy đợt bù này và thông báo cho người nhận đợt bù. Giữ kết quả gốc hợp lệ.",
    "Cancel only this makeup and notify its recipients. Keep valid original results."],
  replacement: ["Chỉ cấp khi đã xác nhận sự cố hệ thống không thể khôi phục. Dừng lượt lỗi. Điểm hợp lệ cao nhất vẫn được giữ.",
    "Use for a confirmed unrecoverable system incident. Stop the failed attempt and keep the highest valid score."],
  makeup: ["Tạo đợt bù liên kết do sự cố hệ thống. Bài gốc vẫn đóng. Giữ điểm hợp lệ cao nhất của cả quiz hoặc từng chặng.",
    "Create a linked makeup after a system incident. The original stays closed. Keep the highest valid score per quiz or stage."],
  extend: ["Giữ nguyên bài đã nộp và hạn riêng dài hơn. Nếu lượt thay thế đã hết hạn sau lượt cũ, cần xác minh và cấp lại. Gia hạn trước khi hết hạn vẫn giữ lượt chưa dùng.",
    "Submitted work stays final and longer individual deadlines stay in place. An expired replacement for a prior attempt requires a new review and grant. Extending before expiry keeps unused attempts."],
  recipients: ["Thêm sinh viên vào đúng đợt giao đang mở. Không tạo đợt khác.", "Add students to this open assessment."],
  archive: ["Giữ nguyên kết quả và quyền xem đáp án đã công bố.", "Keep grades and any published answers available."],
  restore: ["Khôi phục vào danh sách bài đã đóng. Không mở thêm lượt.", "Restore to the closed list. No new attempts will open."],
  publish: ["Sinh viên nhận quiz sẽ có quyền xem đáp án. Nếu cần làm bù sau này, hãy dùng đề khác tương đương.", "Recipients can view answers. Future makeups require a different, equivalent quiz."],
  withdraw: ["Thu hồi quyền xem đáp án. Điểm và câu trả lời giữ nguyên.", "Revoke access to answers. Scores and submissions stay unchanged."],
};

function MakeupQuizPicker({ value, onChange, required, source }) {
  const text = useText();
  const { data, loading, error, refresh } = useApiDataWithErrorToast(getQuizTemplates, []);
  if (error) return <button type="button" className="btn-secondary" onClick={refresh}>{text("Thử lại")}</button>;
  return <label className="block"><span className="field-label">{text("Đề bù tương đương", "Equivalent makeup quiz")}</span>
    <select className="field" value={value} required={required} onChange={e => onChange(e.target.value)} disabled={loading}>
      <option value="">{required ? text("Chọn đề khác", "Choose another quiz") : text("Dùng đề gốc", "Use original quiz")}</option>
      {data.filter(quiz => !validateQuizTemplate(quiz) && (!required || !sameQuizContent(source, quiz)))
        .map(quiz => <option key={quiz.id} value={quiz.id}>{quiz.title}</option>)}
    </select>
    {required && <span className="text-sm text-portal-muted">{text("Đã từng công bố đáp án. Chọn đề khác tương đương, không chỉ đảo câu hỏi và lựa chọn.",
      "Answers were previously published. Choose a different equivalent quiz. Reordering questions and choices is insufficient.")}</span>}
  </label>;
}

function AffectedStages({ available, stages, setStages }) {
  const text = useText();
  const { lessonName } = useClassrooms();
  return <fieldset className="space-y-2">
    <legend className="field-label">{text("Chặng bị ảnh hưởng", "Affected stages")}</legend>
    <p className="text-sm text-portal-muted">{text("Có thể chọn cả chặng đã giao bị khóa do lỗi ở chặng trước. Thứ tự mở vẫn giữ nguyên.",
      "Include assigned stages blocked by an earlier failure. Their unlock order stays the same.")}</p>
    {Object.entries(available).map(([lesson, levels]) => <div key={lesson} className="flex flex-wrap items-center gap-4">
      <strong>{lessonName(lesson)}</strong>
      {levels.map(level => <label key={level} className="inline-flex items-center gap-2">
        <input type="checkbox" checked={stages[lesson]?.includes(level) ?? false} onChange={event => {
          const list = stages[lesson] ?? [];
          setStages({ ...stages, [lesson]: event.target.checked ? [...list, level] : list.filter(n => n !== level) });
        }} />{text(`Chặng ${level}`, `Stage ${level}`)}
      </label>)}
    </div>)}
  </fieldset>;
}

export default function WorkActionDialog({ classroom, work, works, record, students, action, title, onClose, reload, refreshing, onAnswerChange }) {
  const text = useText();
  const { lessonName, classData } = useClassrooms();
  const toast = useActionToast();
  const reportDeadline = useReportDeadline();
  const deadlineLabel = work.dueAt ? reportDeadline(work) : dueLabel(record ?? {});
  const [reason, setReason] = useState("");
  const [selection, setSelection] = useState([]);
  const [wholeClass, setWholeClass] = useState(false);
  const [settings, setSettings] = useState({ due: "" });
  const [quizTemplateId, setQuizTemplateId] = useState("");
  const [stages, setStages] = useState({});
  const [transition, setTransition] = useState("");
  const [scopeKey, setScopeKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const targeted = needsStudents(action);
  const incident = action === "incident";
  const candidates = targeted ? actionStudents(students, work, action, works) : [];
  const transitions = incident ? ["CONFIRMED", "RESOLVED", "VERIFYING", "FINAL_LOSS"]
    .filter(next => candidates.some(row => canSetIncident(work, studentResult(row, work), next))) : [];
  const status = transitions.includes(transition) ? transition : transitions[0];
  const game = work.kind !== "quiz" && Object.keys(work.stages ?? {}).length > 0;
  const overlaps = game && action === "replacement" ? students.filter(row => {
    const result = studentResult(row, work);
    return result?.incidentStatus === "CONFIRMED" && overlapsReplacement(work, result);
  }) : [];
  const reviewReceipt = incident && work.kind === "quiz" && candidates.some(row => {
    const result = studentResult(row, work);
    return pendingIncident(result) && result.completed && result.missingScore;
  });
  const grantStages = isRecovery(action) && game;
  const groups = grantStages ? recoveryGroups(work, candidates) : [];
  const group = scopeKey ? groups.find(item => item.key === scopeKey) : groups[0];
  const choices = incident ? candidates.filter(row => canSetIncident(work, studentResult(row, work), status))
    : grantStages ? group?.students ?? [] : candidates;
  const eligible = choices.filter(row => incident || !row.unavailable).map(row => row.userId);
  const selected = selectedStudentIds(eligible, selection);
  const selectedRows = choices.filter(row => selected.includes(row.userId));
  const requiredAt = requiredDeadlineAt(action, work, selectedRows);
  const deadline = useClassroomDeadline(settings, targeted && !incident,
    { required: action === "extend" || action === "makeup", requiredAt });
  const chooseStages = incident && status === "CONFIRMED" && game;
  const scope = chooseStages ? stages : grantStages ? group?.stages : null;
  const prerequisite = scope && missingPrerequisite(work, works, selectedRows, scope);
  const quizMakeup = work.kind === "quiz" && action === "makeup";
  const needsOtherQuiz = quizMakeup && (!record || work.answersPublished || work.answersEverPublished ||
    record.answersPublished || record.answersEverPublished);
  const changingAnswers = action === "publish" || action === "withdraw";
  const risks = action === "publish" ? publicationRisks(work, works, students, record, classData(classroom.id).quizzes) : [];
  const disabled = busy || refreshing || (needsReason(action) && !reason.trim()) ||
    (targeted && ((!wholeClass && (!selected.length || selection.length !== selected.length)) || !deadline.canSubmit)) ||
    Boolean(prerequisite) || (chooseStages && !Object.values(stages).some(list => list.length)) || (needsOtherQuiz && !quizTemplateId);
  const note = work.parentId && action === "cancel" ? "cancelMakeup" : action;
  const showImpact = action === "cancel" || action === "close";
  const noRecovery = isRecovery(action) && !choices.length;
  const emptyMessage = isRecovery(action)
    ? text("Chưa có sinh viên đủ điều kiện. Hãy kiểm tra mục Sự cố kết quả và các lượt đã cấp.",
      "No eligible students. Check Result incidents and previously granted attempts.")
    : action === "recipients" && students.length ? text("Tất cả sinh viên trong lớp đã nhận bài này.", "All students have received this assessment.") : "";

  function recipientDetail(row) {
    const result = studentResult(row, work);
    if (incident) return <>{text(...incidentStatuses[result?.incidentStatus ?? "NONE"])}<IncidentStages result={result} />
      <ReplacementStages result={result} /></>;
    if (action === "replacement" || action === "extend") return <>
      {result?.dueAt && text("Hạn (UTC+7)") + " · " + reportDeadline(result)}
      <ReplacementStages result={result} />
    </>;
    return null;
  }

  async function recheck() {
    if (!showImpact && !targeted && !changingAnswers) return;
    const [fresh] = await Promise.all([
      loadGradebook(classroom.id),
      targeted && !incident && checkCurrentClass(classroom.id, students, text),
    ]);
    const current = fresh.works.find(item => item.id === work.id);
    if (!current || (targeted && fresh.exportedAt) || (changingAnswers && answerAction(current, record) !== action) ||
        actionSnapshot(work, works, students, action, selected) !== actionSnapshot(current, fresh.works, fresh.students, action, selected)) {
      throw Object.assign(new Error(text("Phạm vi hoặc trạng thái bài đã thay đổi. Hãy kiểm tra lại trước khi xác nhận.",
        "Assessment scope or status changed. Review the updated details before confirming.")), { status: 409 });
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (saving.current || disabled || (targeted && !deadline.validate())) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await recheck();
      const payload = workPayload({ action, reason, selected, wholeClass, settings, stages: scope, quizTemplateId, status, requiredAt });
      const saved = await performWorkAction(work, action, payload);
      if (changingAnswers && saved?.id === work.id && typeof saved.answersPublished === "boolean") onAnswerChange(saved);
      toast(text("Đã cập nhật bài giao.", "Assessment updated."));
      onClose();
      await reload();
    } catch (failure) {
      if (!deadline.showServerError(failure.fields)) setError(failure.message);
      if ([403, 404, 409].includes(failure.status)) {
        // A changed scope or transition must never inherit approval for the previous selection.
        setSelection([]);
        setWholeClass(false);
        setTransition("");
        setScopeKey("");
        setStages({});
        setReason("");
        await reload();
      }
    } finally {
      setBusy(false);
      saving.current = false;
    }
  }

  return <AdminDetailsDialog title={title} closeDisabled={busy} onClose={onClose}>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-4">
        <div><p className="font-semibold wrap-anywhere">{classroom.name} · {work.title}</p>
          <p className="my-2 text-sm wrap-anywhere">{text("Mã đợt", "Assessment ID")} · #{work.id.slice(-8)}
            {deadlineLabel && <> · {text("Hạn chung (UTC+7)", "Class deadline (UTC+7)")} · {deadlineLabel}</>}
          </p>
          <p className="text-sm text-portal-muted">{text(...explanations[note])}</p>
        </div>
        {risks.length > 0 && <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p>{text("Công bố lúc này có thể để lộ đáp án cho sinh viên còn được làm bù. Hãy kiểm tra các đợt bù đang mở.",
            "Publishing now may reveal answers to students who can still take a makeup. Review these open makeups.")}</p>
          <ul className="mt-2 list-inside list-disc">{risks.map(risk => <li key={risk.id} className="wrap-anywhere">
            {risk.title} · {`#${risk.id.slice(-8)}`} · {risk.known
              ? text("trùng đề", "same questions and options")
              : text("chưa đối chiếu được đề", "questions not yet verified")}
          </li>)}</ul>
        </div>}
        {showImpact && <ImpactSummary work={work} works={works} action={action} />}
        {work.parentId && game && action === "cancel" && <p className="text-sm text-amber-800">
          {text("Nếu việc hủy làm mất chặng tiên quyết của đợt bù đang mở, hãy xử lý đợt phụ thuộc trước.",
            "If cancellation removes a prerequisite stage for an open makeup, handle the dependent makeup first.")}
        </p>}
        {targeted && <>
          {incident && <IncidentTransition status={status} choices={transitions}
            onChange={next => { setTransition(next); setSelection([]); setStages({}); setReason(""); setError(""); }} />}
          {reviewReceipt && <p className="text-sm text-amber-800">
            {text("Điểm hợp lệ của lượt thay thế hoặc đợt bù vẫn được giữ. Nếu biên nhận cũ còn mâu thuẫn, hãy xác minh riêng. Khi không thể khôi phục và đã hết thời gian làm bù, hãy đóng bài rồi kết luận phần kết quả bị mất trước khi xuất.",
              "Valid replacement and makeup scores are kept. Review conflicting earlier receipts separately. If recovery fails and no makeup time remains, close the assessment and finalize the lost result before exporting.")}
          </p>}
          {grantStages && <RecoveryScope work={work} groups={groups} selectedGroup={group}
            onChange={key => { setScopeKey(key); setSelection([]); setError(""); }} />}
          {overlaps.length > 0 && <div className="text-sm text-amber-800">
            <p>{text("Chặng trùng với lượt thay thế còn hiệu lực hoặc chưa rõ phạm vi. Chỉ cấp thêm cho các chặng độc lập.",
              "The affected stages overlap an active replacement or its scope is unknown. Only separate stages can receive another grant.")}</p>
            <ul className="max-h-32 overflow-y-auto">{overlaps.map(row => <li key={row.userId} className="wrap-anywhere">
              {row.name} · {row.email}<ReplacementStages result={studentResult(row, work)} />
            </li>)}</ul>
          </div>}
          {action === "extend" && <label className="flex items-center gap-2"><input type="checkbox"
            checked={wholeClass} onChange={e => setWholeClass(e.target.checked)} />
            {text("Gia hạn chung cho toàn bộ người nhận", "Extend for all recipients")}</label>}
          {!wholeClass && (!incident || status) && <StudentRecipientPicker students={choices.map(row => ({ ...row, id: row.userId }))}
            eligible={eligible} selected={selected} onChange={setSelection} quiz={work.kind === "quiz"}
            detail={recipientDetail} emptyMessage={emptyMessage} />}
          {noRecovery && <InstructorLink replace className="block font-semibold underline" to={workPath(classroom.id, work.id, "incident")}>
            {text("Xem sự cố kết quả", "Review result incidents")}
          </InstructorLink>}
          {!wholeClass && selection.length !== selected.length && <p role="alert" className="text-red-700">
            {text("Danh sách đủ điều kiện đã đổi.", "Eligibility has changed.")}{" "}
            <button type="button" className="underline" onClick={() => setSelection([])}>{text("Chọn lại", "Select again")}</button>
          </p>}
          {chooseStages && <AffectedStages available={work.stages} stages={stages} setStages={setStages} />}
          {prerequisite && <p role="alert" className="text-sm text-red-700">
            {prerequisite.name} · {lessonName(prerequisite.lesson)} · {text(`Cần xử lý chặng ${prerequisite.stage} trước.`,
              `Resolve stage ${prerequisite.stage} first.`)}
          </p>}
          {quizMakeup && !noRecovery && <MakeupQuizPicker source={record} required={needsOtherQuiz} value={quizTemplateId} onChange={setQuizTemplateId} />}
          {!incident && !noRecovery && !deadline.required && <p className="text-sm text-portal-muted">{text("Để trống để giữ hạn còn hiệu lực. Nếu đã hết hạn, hãy chọn hạn mới.",
            "Leave blank to keep an active deadline. If it has passed, select a new one.")}</p>}
          {!noRecovery && deadline.required && ["replacement", "recipients"].includes(action) && <p role="status" className="text-sm text-portal-muted">
            {text("Hạn hiện tại không còn hiệu lực. Hãy chọn hạn mới trong tương lai.", "The current deadline is no longer valid. Choose a future deadline.")}
          </p>}
          {!incident && !noRecovery && <ClassroomWorkSettings datesOnly required={deadline.required} values={settings} setValues={setSettings} deadline={deadline} />}
        </>}
        {needsReason(action) && !noRecovery && (!incident || status) && <label className="block"><span className="field-label">{text("Lý do *", "Reason *")}</span>
          <textarea className="field" rows={3} maxLength={1000} required value={reason} onChange={e => setReason(e.target.value)} />
        </label>}
        {error && <p role="alert" className="text-red-700">{text(error)}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn-secondary" type="button" onClick={onClose}>{text("Quay lại", "Back")}</button>
          {!noRecovery && (!incident || status) && <button className="btn-primary" type="submit" disabled={disabled}>{busy ? text("Đang lưu…")
            : risks.length ? text("Vẫn công bố", "Publish anyway")
              : incident ? text("Xác nhận xử lý", "Confirm action") : title}</button>}
        </div>
      </fieldset>
    </form>
  </AdminDetailsDialog>;
}
