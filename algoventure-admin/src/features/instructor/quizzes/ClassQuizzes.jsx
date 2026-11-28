import { dueLabel } from "../workspace/classroomWorkPolicy";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useText } from "../../../preferences/preferencesContext";
import InstructorLink from "../workspace/InstructorLink";
import { progressResultsPath } from "../workspace/useInstructorNavigation";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { ClipboardList, Eye, Plus } from "lucide-react";
import { useClassrooms } from "../workspace/useClassrooms";
import { getQuizStatusLabel } from "./quizStatus";

export default function ClassQuizzes({ classId }) {
  const text = useText();
  const { classes, quizzes } = useClassrooms();
  const rows = quizzes.filter(quiz => quiz.status !== "Draft" && (!classId || quiz.classId === classId));
  const classroom = classes.find((item) => item.id === classId);
  const addQuizPath = classroom && !classroom.archivedAt ? `/instructor/quizzes?${new URLSearchParams({ classId })}` : null;
  const pagination = usePagination(rows, classId, useInstructorParams("quizPage"));
  const columns = [
    {
      key: "title", title: text("Tên bộ câu hỏi", "Quiz name"), layout: "primary",
      render: (quiz) => <>
        <div className="font-semibold text-slate-900 wrap-anywhere">{quiz.title}</div>
        {quiz.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 wrap-anywhere">{quiz.description}</p>}
      </>,
    },
    ...(!classId ? [{ key: "class", title: text("Lớp học"), render: (quiz) => classes.find((item) => item.id === quiz.classId)?.name }] : []),
    { key: "questions", title: text("Số câu hỏi"), render: (quiz) => quiz.questions.length },
    { key: "points", title: text("Tổng điểm"), render: (quiz) => quiz.questions.reduce((sum, question) => sum + question.points, 0) },
    { key: "due", title: text("Hạn hoàn thành"), render: (quiz) => dueLabel(quiz) || text("Chưa đặt") },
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
            <InstructorLink className="btn-row-action" aria-label={`${text("Xem kết quả", "View results")} · ${quiz.title}`}
              to={progressResultsPath(quiz.classId, "quizzes", quiz.id)}>{text("Xem kết quả", "View results")}</InstructorLink>
            <InstructorLink className="btn-row-action" aria-label={`${text("Xem và làm thử")}: ${quiz.title}`} to={`${quizUrl}?tab=preview`}>
              <Eye aria-hidden="true" />{text("Xem và làm thử")}
            </InstructorLink>
          </div>
        );
      },
    },
  ];
  return (
    <div>
      <div className="instructor-section-actions mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-slate-900">{text("Bộ câu hỏi trắc nghiệm")}</h2>
        </div>
        {rows.length > 0 && addQuizPath && (
          <InstructorLink className="btn-primary" to={addQuizPath}>
            <Plus size={17} />
            {text("Giao quiz", "Assign quiz")}
          </InstructorLink>
        )}
      </div>
      {rows.length ? (
        <div className="panel overflow-hidden">
          <RecordTable label={text("Bộ câu hỏi trắc nghiệm")} columns={columns} rows={pagination.items} />
          <Pagination pagination={pagination} />
        </div>
      ) : (
        <div className="panel p-12 text-center">
          <ClipboardList size={36} className="mx-auto mb-4 text-slate-300" />
          <h3 className="font-semibold text-slate-800">
            {classroom ? text("Lớp chưa có bộ câu hỏi") : text("Chưa có bộ câu hỏi")}
          </h3>
          {addQuizPath && (
            <InstructorLink className="btn-primary mt-5" to={addQuizPath}>
              <Plus size={17} />
              {text("Giao quiz", "Assign quiz")}
            </InstructorLink>
          )}
        </div>
      )}
    </div>
  );
}
