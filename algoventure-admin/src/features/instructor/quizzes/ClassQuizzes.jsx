import { mayAssign, workPath } from "../workspace/assessmentPolicy";
import { dueLabel } from "../workspace/classroomWorkPolicy";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useText } from "../../../preferences/preferencesContext";
import InstructorLink from "../workspace/InstructorLink";
import { progressResultsPath } from "../workspace/useInstructorNavigation";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { Eye, Plus } from "lucide-react";
import { useClassrooms } from "../workspace/useClassrooms";
import { getQuizStatusLabel } from "./quizStatus";
import ClassWorkRemovalButton from "../workspace/ClassWorkRemovalButton";
import ClassWorkArchiveFilter from "../workspace/ClassWorkArchiveFilter";

export default function ClassQuizzes({ classId, room }) {
  const text = useText();
  const { classData, quizzes, removeQuiz } = useClassrooms();
  const { classroom: stored, quizzes: classQuizzes } = classData(classId);
  const classroom = room ?? stored;
  const controls = useInstructorParams("quizPage");
  const showArchived = controls.params.get("archived") === "1";
  const rows = classroom?.archivedAt ? classQuizzes :
    (classId ? classQuizzes : quizzes).filter(quiz => Boolean(quiz.archivedAt) === showArchived);
  const addQuizPath = mayAssign(classroom) && !showArchived
    ? `/instructor/quizzes?${new URLSearchParams({ classId })}` : null;
  const pagination = usePagination(rows, classId, controls);
  const columns = [
    {
      key: "title", title: text("Tên bộ câu hỏi", "Quiz name"), layout: "primary",
      render: (quiz) => <>
        <div className="font-semibold text-slate-900 wrap-anywhere">{quiz.title}</div>
        {quiz.parentId && <InstructorLink className="text-xs underline" to={workPath(quiz.classId, quiz.parentId)}>
          {text("Bù cho bài", "Makeup for")} #{quiz.parentId.slice(-8)}
        </InstructorLink>}
        {quiz.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 wrap-anywhere">{quiz.description}</p>}
      </>,
    },
    ...(!classId ? [{ key: "class", title: text("Lớp học"), render: (quiz) => classData(quiz.classId).classroom?.name }] : []),
    { key: "questions", title: text("Số câu hỏi"), render: (quiz) => quiz.questions.length },
    { key: "points", title: text("Tổng trọng số", "Total weight"), render: (quiz) => quiz.questions.reduce((sum, question) => sum + question.points, 0) },
    { key: "due", title: text("Hạn hoàn thành"), render: (quiz) => dueLabel(quiz) || text("Chưa đặt") },
    {
      key: "recipients", title: text("Từng được giao", "All recipients"),
      render: ({ recipientCount }) => recipientCount === null ? text("Cả lớp", "Whole class") : recipientCount ?? "—",
    },
    {
      key: "status", title: text("Trạng thái"),
      render: (quiz) => {
        const badgeClass = quiz.archivedAt || quiz.status === "Closed"
          ? "instructor-badge-closed" : "";
        return <span className={`instructor-badge ${badgeClass}`}>{text(getQuizStatusLabel(quiz))}</span>;
      },
    },
    {
      key: "actions", title: text("Thao tác"), layout: "actions",
      render: (quiz) => {
        const quizUrl = `/instructor/classes/${quiz.classId}/quizzes/${quiz.id}`;
        return (
          <div className="table-actions">
            {quiz.status !== "Draft" && <InstructorLink className="btn-row-action"
              aria-label={`${text("Xem kết quả", "View results")} · ${quiz.title}`}
              to={progressResultsPath(quiz.classId, "quizzes", quiz.id)}>{text("Xem kết quả", "View results")}</InstructorLink>}
            <InstructorLink className="btn-row-action" aria-label={`${text("Xem và làm thử")}: ${quiz.title}`} to={`${quizUrl}?tab=preview`}>
              <Eye aria-hidden="true" />{text("Xem và làm thử")}
            </InstructorLink>
            {quiz.status !== "Draft" && <InstructorLink className="btn-row-action" to={workPath(quiz.classId, quiz.id)}>
              {text("Quản lý bài", "Manage work")}
            </InstructorLink>}
            {mayAssign(classroom) && quiz.status === "Draft" && !quiz.archivedAt &&
              <ClassWorkRemovalButton item={quiz} onRemove={removeQuiz} />}
          </div>
        );
      },
    },
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="w-full font-semibold sm:w-auto">{text("Bộ câu hỏi trắc nghiệm")} ({rows.length})</h2>
        {classroom && !classroom.archivedAt && <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-3">
          {addQuizPath && <InstructorLink className="btn-primary" to={addQuizPath}>
            <Plus size={17} aria-hidden="true" />
            {text("Giao quiz", "Assign quiz")}
          </InstructorLink>}
          <ClassWorkArchiveFilter controls={controls} />
        </div>}
      </div>
      <div className="panel overflow-hidden">
        <RecordTable
          label={text("Bộ câu hỏi trắc nghiệm")}
          columns={columns}
          rows={pagination.items}
          emptyMessage={showArchived ? text("Chưa có quiz đã lưu trữ.", "No archived quizzes.")
            : text(classroom ? "Lớp chưa có bộ câu hỏi" : "Chưa có bộ câu hỏi")}
        />
        <Pagination pagination={pagination} />
      </div>
    </div>
  );
}
