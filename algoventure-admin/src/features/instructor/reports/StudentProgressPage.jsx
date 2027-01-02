import { reportIndex } from "./gradeSummary";
import { scoreLabel, workPath } from "../workspace/assessmentPolicy";
import { memo, useCallback, useEffect, useMemo } from "react";
import { AlertCircle, Search } from "lucide-react";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { watchVisibleData } from "../../../shared/hooks/watchVisibleData";
import { getClassroomState } from "../workspace/instructorWorkspaceService";
import { buildClassIndex } from "../workspace/classIndex";
import { usePagination } from "../../../shared/hooks/usePagination";
import ClassroomFilter from "../classrooms/ClassroomFilter";
import { useClassroomScope } from "../classrooms/useClassroomScope";
import { ProgressAction, ProgressBackLink } from "./StudentProgressLinks";
import InstructorLink from "../workspace/InstructorLink";
import { PageHeader } from "../workspace/PageHeader";
import { filterStudents } from "./filterStudents";
import { CreditedMakeup, DueDate, PracticeProgress, QuizScore, RecordStatus, RefreshReport, ReportLoad } from "./ProgressReporting";
import { getAssignmentResults, getQuizResults, loadProgressWithGrades, studentDetailsPath } from "./progressService";
import PracticeStatistics from "./AttemptStatistics";
import { workOptions } from "./workOptions";
import { reportDate, reportTime, useReportDeadline } from "./reportTime";

const kinds = [
  ["assignments", "Bộ thử thách", "Challenge sets"],
  ["quizzes", "Quiz", "Quizzes"],
];

export default function StudentProgressPage() {
  const text = useText();
  // Membership can stay unchanged while a learner submits, improves a score or receives a makeup.
  // Fetch the current totals on entry instead of reusing the workspace opened before that result.
  const { data, refresh, loading, error } = useApiDataWithErrorToast(getClassroomState, null);
  const snapshot = useMemo(() => data && { ...data, ...buildClassIndex(data) }, [data]);
  useEffect(() => watchVisibleData(refresh, { poll: true, paused: loading }), [refresh, loading]);
  if (error) return <div className="panel p-5" role="alert">{text(error)}
    <button className="btn-secondary ml-3" onClick={refresh}>{text("Thử lại")}</button>
  </div>;
  if (!snapshot) return <p role="status" className="panel p-5">{text("Đang tải kết quả…")}</p>;
  return <ProgressView snapshot={snapshot} />;
}

function ProgressView({ snapshot }) {
  const text = useText();
  const scope = useClassroomScope(snapshot);
  const { controls } = scope;
  const { params, page, setPage, update } = controls;
  const kind = kinds.find(([value]) => value === params.get("tab"))?.[0] ?? "assignments";
  const query = params.get("q") ?? "";
  const workId = params.get("workId") ?? "";
  const records = scope[kind];
  const works = useMemo(() => records.filter(work => work.status !== "Draft"), [records]);
  const selected = workId && works.find(work => work.id === workId);

  useEffect(() => {
    if (workId && !selected) update({ workId: "" }, ["studentPage"]);
  }, [workId, selected, update]);

  // Work-specific results are already searched and paginated by the server.
  const rows = useMemo(() => selected ? [] : filterStudents(scope.rows, query), [scope.rows, query, selected]);
  const pagination = usePagination(rows, scope.selected, controls);
  const tableSearch = params.toString();
  return <div className="mx-auto max-w-6xl">
    <ProgressBackLink className="mb-4" />
    <PageHeader title={text("Tiến độ học tập")}>
      {scope.classroom && <InstructorLink className="btn-secondary" to={workPath(scope.classroom.id, selected?.id)}>
        {text("Bảng điểm hiện tại", "Current grades")}
      </InstructorLink>}
    </PageHeader>
    <section className="panel overflow-hidden">
      <div className="progress-filters" role="group" aria-label={text("Lọc tiến độ", "Filter progress")}>
        <label className="progress-search">
          <span className="sr-only">{text("Tìm sinh viên")}</span>
          <Search size={18} aria-hidden="true" />
          <input type="search" className="field" value={query} placeholder={text("Tìm tên hoặc email...")}
            onChange={(event) => controls.set("q", event.target.value, true)} />
        </label>
        <ClassroomFilter scope={{
          ...scope, select: (classId) => update({
            classId, workId: selected && (!classId || classId === selected.classId) ? selected.id : "",
          }, ["studentPage"])
        }} />
        <div className="progress-kinds" role="group" aria-label={text("Loại bài", "Work type")}>
          {kinds.map(([value, vi, en]) => <button type="button" key={value} aria-pressed={kind === value}
            onClick={() => { if (kind !== value) update({ tab: value, workId: "" }, ["studentPage"]); }}>
            {text(vi, en)}
          </button>)}
        </div>
        <label className="progress-work">
          <span className="sr-only">{text("Chọn bài", "Select work")}</span>
          <select className="field" value={selected?.id ?? ""} onChange={(event) => controls.set("workId", event.target.value, true)}>
            <WorkChoices works={works} kind={kind} classNames={scope.labels} />
          </select>
        </label>
      </div>
      {scope.invalid ? <p role="alert" className="p-5">{text("Không tìm thấy lớp bạn phụ trách.")}</p>
        : selected ? <WorkRows key={`${kind}/${selected.id}`}
          work={selected} roster={snapshot.classData(selected.classId).students} kind={kind}
          page={page} setPage={setPage} query={query.trim()} tableSearch={tableSearch} classNames={scope.labels} />
          : <ProgressTable rows={pagination.items} kind={kind} pagination={pagination} tableSearch={tableSearch} classNames={scope.labels} />}
    </section>
  </div>;
}

const WorkChoices = memo(function WorkChoices({ works, kind, classNames }) {
  const text = useText();
  const allWorkLabel = kind === "assignments"
    ? text("Tất cả bộ thử thách", "All challenge sets")
    : text("Tất cả quiz", "All quizzes");
  return <>
    <option value="">{works.length ? allWorkLabel : text("Chưa có bài được giao", "No assigned work")}</option>
    {workOptions(works, classNames).map(({ work, classroom, occurrence, deliveryId }) => (
      <option key={work.id} value={work.id}>
        {[work.title, work.parentId && text(`Bù cho bài #${work.parentId.slice(-8)}`, `Makeup for #${work.parentId.slice(-8)}`),
        classroom, work.due ? [reportDate(work.due), work.dueTime && work.dueTime.slice(0, 5) + " (UTC+7)"].filter(Boolean).join(" ")
          : text("Chưa đặt hạn"),
        occurrence && text(`Lần giao ${occurrence}`, `Delivery ${occurrence}`),
        deliveryId && text(`Mã giao ${deliveryId}`, `Delivery ID ${deliveryId}`)].filter(Boolean).join(", ")}
      </option>
    ))}
  </>;
});

function WorkRows({ work, roster, kind, page, setPage, query, tableSearch, classNames }) {
  const text = useText();
  const { classId, id } = work;
  const getResults = kind === "quizzes" ? getQuizResults : getAssignmentResults;
  const request = useApiDataWithErrorToast(useCallback(() =>
    loadProgressWithGrades(classId, () => getResults(classId, id, page, query), { workId: id, query }),
  [getResults, classId, id, page, query]), null);
  return <ReportLoad request={request} poll>{data => {
    const bind = reportIndex(data.book, roster);
    const rows = data.items.map(({ student, assignment, quiz }) => ({
      ...student, id: student.enrollmentId, classId,
      assignment: bind(student, assignment), quiz: bind(student, quiz),
    }));
    if (rows.some(row => row.assignment?.needsRefresh || row.quiz?.needsRefresh)) return <RefreshReport refresh={request.refresh} />;
    return <>
      {kind === "assignments" && data.book.works.find(item => item.id === id)?.status !== "Canceled" && <div className="border-t border-portal-line px-5 py-4">
        <PracticeStatistics book={data.book} workId={id} />
      </div>}
      <ProgressTable rows={rows} kind={kind} workId={id} pagination={{ ...data, setPage }} tableSearch={tableSearch} classNames={classNames} />
      {page > 0 && !data.items.length && <button type="button" className="btn-secondary m-4" onClick={() => setPage(0)}>
        {text("Về trang đầu")}
      </button>}
    </>;
  }}</ReportLoad>;
}

function ProgressTable({ rows, kind, workId, pagination, tableSearch, classNames }) {
  const text = useText();
  const locale = useLocale();
  const reportDeadline = useReportDeadline();

  const columns = [
    {
      key: "student", title: text("Sinh viên"), layout: "primary",
      render: (student) => <div>
        <InstructorLink className="progress-student-link"
          aria-label={[student.name, student.email, classNames.get(student.classId)].filter(Boolean).join(", ")}
          to={studentDetailsPath(student, kind, workId, tableSearch)}>{student.name}</InstructorLink>
        <p className="instructor-student-email">{student.email}</p>
      </div>,
    },
    { key: "class", title: text("Lớp học"), layout: "secondary", render: (student) => classNames.get(student.classId) },
  ];

  if (workId && kind === "assignments") columns.push(
    { key: "status", title: text("Trạng thái"), render: ({ assignment }) => <RecordStatus record={assignment} compact /> },
    { key: "score", title: text("Điểm", "Score"), render: ({ assignment }) => <QuizScore record={assignment} /> },
    { key: "items", title: text("Tiến độ", "Progress"), render: ({ assignment }) =>
      <PracticeProgress completed={assignment.completedItems} assigned={assignment.assignedItems} /> },
    { key: "submitted", title: text("Hoàn thành (UTC+7)"), render: ({ assignment }) =>
      <>{reportTime(assignment.submittedAt)}{!assignment.canceled && <CreditedMakeup result={assignment.official} practice />}</> },
    { key: "due", title: text("Hạn (UTC+7)"), render: ({ assignment }) => <DueDate record={assignment} /> },
  );
  else if (workId && kind === "quizzes") columns.push(
    { key: "status", title: text("Trạng thái nộp", "Submission status"), render: ({ quiz }) => <RecordStatus record={quiz} quiz compact /> },
    { key: "score", title: text("Điểm", "Score"), render: ({ quiz }) => <strong className="text-portal-ink">
      <QuizScore record={quiz} points={quiz.statistics.bestPoints} maxPoints={quiz.maxPoints} />
    </strong> },
    { key: "due", title: text("Hạn (UTC+7)"), render: ({ quiz }) => <DueDate record={quiz} /> },
    { key: "submitted", title: text("Lượt tính điểm (UTC+7)", "Graded submission (UTC+7)"), render: ({ quiz }) =>
      <>{reportTime(quiz.submittedAt)}{!quiz.canceled && <CreditedMakeup result={quiz.official} />}</> },
  );
  else {
    if (kind === "assignments") columns.push({
      key: "practice", title: text("Tiến độ", "Progress"),
      render: student => <PracticeProgress completed={student.completedLessons} assigned={student.assignedLessons} />,
    });
    if (kind === "quizzes") columns.push({
      key: "average", title: text("Điểm quiz trung bình", "Quiz average"), render: student => scoreLabel(student.score, locale),
    }, {
      key: "quizzes", title: text("Quiz đã nộp"), render: (student) => student.quizzesSubmitted,
    });
    columns.push({
      key: "due", title: text("Hạn sắp tới (UTC+7)", "Next due date (UTC+7)"),
      render: student => {
        const deadline = kind === "quizzes"
          ? { dueAt: student.nextQuizDueAt, preciseDeadline: student.nextQuizPreciseDeadline }
          : { dueAt: student.nextGameDueAt, preciseDeadline: student.nextGamePreciseDeadline };
        return deadline.dueAt ? <time dateTime={deadline.dueAt}>{reportDeadline(deadline)}</time> : "—";
      },
    });
    const overdueTitles = {
      assignments: text("Mục thực hành quá hạn", "Overdue practice items"),
      quizzes: text("Quiz quá hạn", "Overdue quizzes"),
    };
    columns.push({
      key: "overdue", title: overdueTitles[kind] ?? text("Bài quá hạn"),
      render: ({ overduePracticeItems, overdueQuizzes }) => {
        const count = kind === "assignments" ? overduePracticeItems : overdueQuizzes;
        if (count == null) return "—";
        return count > 0 ? <span className="progress-overdue"><AlertCircle size={15} aria-hidden="true" />{count}</span> : 0;
      },
    });
  }

  columns.push({
    key: "details", title: text("Xem", "View"), layout: "actions", className: "progress-action-cell",
    render: (student) => <ProgressAction label={text("Xem tiến độ sinh viên", "View student progress")}
      context={[student.name, student.email, classNames.get(student.classId)].filter(Boolean).join(", ")}
      to={studentDetailsPath(student, kind, workId, tableSearch, true)} />,
  });

  return <>
    <RecordTable label={text("Tiến độ sinh viên", "Student progress")} columns={columns} rows={rows}
      emptyMessage={text("Không có sinh viên phù hợp.", "No matching students.")} />
    <Pagination pagination={pagination} />
  </>;
}
