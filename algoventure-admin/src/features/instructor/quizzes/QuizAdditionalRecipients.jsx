import { useCallback, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import { useApiData } from "../../../shared/hooks/useApiData";
import { useActionToast } from "../../../shared/components/useActionToast";
import { useClassrooms } from "../workspace/useClassrooms";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import StudentRecipientPicker from "../workspace/StudentRecipientPicker";
import { eligibleStudentIds, selectedStudentIds } from "../workspace/studentRecipients";
import { fetchQuizRecipientOptions } from "../workspace/instructorWorkspaceService";
import { useInstructorNavigation } from "../workspace/useInstructorNavigation";
import { dueLabel } from "../workspace/classroomWorkPolicy";
import { translateQuizError } from "./quizValidation";

export default function QuizAdditionalRecipients({ classroom, quiz, available }) {
  const text = useText();
  const toast = useActionToast();
  const { finish } = useInstructorNavigation();
  const { addQuizRecipients, refresh } = useClassrooms();
  const [selection, setSelection] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const load = useCallback(() => available ? fetchQuizRecipientOptions(classroom.id, quiz.id) : [],
    [available, classroom.id, quiz.id]);
  const roster = useApiData(load, []);
  const receivedIds = roster.data.filter((student) => student.alreadyReceived).map((student) => student.userId);
  const eligible = eligibleStudentIds(roster.data, receivedIds);
  const selected = selectedStudentIds(eligible, selection);
  const ready = available && !roster.loading && !roster.error;

  async function deliver(event) {
    event.preventDefault();
    if (submitting.current || !ready || !selected.length) return;
    setSelection(selected);
    submitting.current = true;
    setIsSubmitting(true);
    try {
      await addQuizRecipients(classroom.id, quiz.id, selected);
      finish({ message: text("Đã cập nhật người nhận quiz.", "Quiz recipients updated.") });
    } catch (failure) {
      toast(translateQuizError(failure.message, text), true);
      if (failure.status === 409) await Promise.all([roster.refresh(), refresh()]);
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className="instructor-authoring mx-auto max-w-6xl">
      <InstructorBackLink>{text("Quay lại quiz", "Back to quiz")}</InstructorBackLink>
      <PageHeader title={text("Giao bổ sung", "Assign to more students")} />
      <form onSubmit={deliver}>
        <fieldset className="instructor-compact-panel panel space-y-5 p-5" disabled={isSubmitting}>
          <p className="font-semibold">{quiz.title} · {classroom.name}</p>
          <p className="text-sm text-portal-muted">{quiz.due
            ? `${text("Hạn hiện tại (UTC+7)", "Current deadline (UTC+7)")} · ${dueLabel(quiz)}`
            : text("Chưa đặt hạn", "No due date")}</p>
          {!available && <p role="status">{text("Quiz hoặc lớp học đã ngừng nhận giao bổ sung.",
            "The quiz or classroom is no longer open for delivery.")}</p>}
          {available && roster.loading && <p role="status">{text("Đang tải danh sách sinh viên…", "Loading students…")}</p>}
          {available && !roster.loading && roster.error && (
            <div className="space-y-2" role="alert">
              <p>{translateQuizError(roster.error, text)}</p>
              <button type="button" className="btn-secondary" onClick={roster.refresh}>{text("Thử lại", "Try again")}</button>
            </div>
          )}
          {ready && (
            <StudentRecipientPicker students={roster.data} eligible={eligible} selected={selected} onChange={setSelection} quiz />
          )}
          <div className="instructor-action-bar">
            <InstructorBackLink plain className="btn-secondary">{text("Hủy", "Cancel")}</InstructorBackLink>
            <button type="submit" className="btn-primary" disabled={!ready || !selected.length}>
              <Send size={16} aria-hidden="true" />{isSubmitting
                ? text("Đang lưu…")
                : text("Xác nhận giao bổ sung", "Confirm additional assignment")}
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
