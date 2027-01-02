import { dueSoon, practiceItems, reportIndex } from "./gradeSummary";
import { useCallback, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { ClipboardCheck, History, Layers } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useClassrooms } from "../workspace/useClassrooms";
import InstructorLink from "../workspace/InstructorLink";
import { ProgressAction } from "./StudentProgressLinks";
import StudentHistoryDialog from "./StudentHistoryDialog";
import { duplicateDeliveryCodes } from "./workOptions";
import { CreditedMakeup, DueDate, PracticeOutcome, PracticeProgress, PracticeScore, QuizScore, RecordStatus, RefreshReport, ReportLoad, StudentReportCard, StudentReportHeader } from "./ProgressReporting";
import { reportTime } from "./reportTime";
import {
  getStudentAssignment, getStudentProgress, loadProgressWithGrades, practiceHistoryPath, studentAssignmentPath, studentProgressPath,
} from "./progressService";
import { useInstructorParams } from "../workspace/useInstructorParams";

const reportFilters = new Set(["missing", "soon", "overdue", "canceled"]);

function matches(record, filter) {
  if (record.needsRefresh) return !filter;
  if (filter === "canceled") return record.canceled;
  if (record.canceled) return !filter;
  if (filter === "soon") return dueSoon(record);
  if (filter === "submitted") return record.completed ?? record.statistics?.submissions > 0;
  if (filter === "missing" && record.applicabilityKnown === false) return false;
  if (filter === "missing" && record.completed != null) return !record.completed;
  // Match the class totals. Makeups keep their own deadlines in the full history.
  if (filter === "overdue") return !record.completed && !record.work?.parentId && record.timing === "OVERDUE";
  if (filter === "missing") return record.statistics
    ? record.applicabilityKnown && record.statistics.submissions === 0 : record.completedItems < record.assignedItems;
  return true;
}

export default function StudentProgressDetailPage() {
  const { classId, enrollmentId } = useParams();
  return <StudentProgressDetail key={`${classId}/${enrollmentId}`} classId={classId} enrollmentId={enrollmentId} />;
}

function StudentProgressDetail({ classId, enrollmentId }) {
  const text = useText();
  const { classData } = useClassrooms();
  const path = studentProgressPath(classId, enrollmentId);
  const [historyQuiz, setHistoryQuiz] = useState(null);
  const quizId = useInstructorParams().params.get("quizId");
  const request = useApiDataWithErrorToast(useCallback(() =>
    loadProgressWithGrades(classId, () => getStudentProgress(path, quizId)), [path, quizId, classId]), null);
  const report = request.error || request.data?.needsRefresh ? null : request.data;
  return <div className="progress-detail mx-auto max-w-6xl">
    <StudentReportHeader classId={classId}
      className={report?.className ?? classData(classId).classroom?.name}
      title={report?.student.name ?? text("Chi tiết tiến độ sinh viên")} />
    <ReportLoad request={request} poll>
      {(data) => <>
        <p className="-mt-3 mb-5 text-sm text-portal-muted wrap-anywhere">{data.student.email}</p>
        <StudentReport report={data} onQuizHistory={setHistoryQuiz} roster={classData(classId).students} refresh={request.refresh} />
      </>}
    </ReportLoad>
    {historyQuiz && <StudentHistoryDialog quiz name={historyQuiz.title}
      path={`${path}/quizzes/${encodeURIComponent(historyQuiz.id)}`} onClose={() => setHistoryQuiz(null)} />}
  </div>;
}

function StudentReport({ report: data, onQuizHistory, roster, refresh }) {
  const report = useMemo(() => {
    const bind = reportIndex(data.book, roster);
    const linked = item => bind(data.student, item);
    return { ...data, assignments: data.assignments.map(linked), quizzes: data.quizzes.map(linked) };
  }, [data, roster]);
  const text = useText();
  const controls = useInstructorParams("assignmentPage");
  const requestedFilter = controls.params.get("filter");
  const deliveryCodes = useMemo(() => duplicateDeliveryCodes(report.assignments), [report.assignments]);
  const overdueAssignments = report.assignments.filter((record) => matches(record, "overdue"));
  const overdueQuizzes = report.quizzes.filter((record) => matches(record, "overdue"));
  const defaultTab = requestedFilter === "overdue" && !overdueAssignments.length && overdueQuizzes.length > 0
    ? "quizzes" : "assignments";
  const requestedTab = controls.params.get("tab");
  const tab = ["assignments", "quizzes"].includes(requestedTab) ? requestedTab : defaultTab;
  const showQuiz = tab === "quizzes";
  const filter = reportFilters.has(requestedFilter) || (showQuiz && requestedFilter === "submitted") ? requestedFilter : "";
  const quizControls = useInstructorParams("quizPage");
  const assignmentId = controls.params.get("assignmentId");
  const quizId = controls.params.get("quizId");
  const prioritize = (records, selectedId) => {
    const rows = [...records];
    const index = rows.findIndex((row) => row.id === selectedId);
    if (index > 0) rows.unshift(...rows.splice(index, 1));
    return rows;
  };
  const matchingAssignments = filter === "overdue"
    ? overdueAssignments
    : report.assignments.filter((record) => matches(record, filter));
  const matchingQuizzes = filter === "overdue" ? overdueQuizzes : report.quizzes.filter((record) => matches(record, filter));
  const assignmentPage = usePagination(prioritize(matchingAssignments, assignmentId), filter, controls);
  const quizPage = usePagination(prioritize(matchingQuizzes, quizId), filter, quizControls);
  const quizColumns = [
    {
      key: "title", title: text("Bài trắc nghiệm", "Quiz"), layout: "primary",
      render: (record) => record.statistics.submissions > 0 ? (
        <button type="button" className="progress-student-link instructor-touch-link" aria-haspopup="dialog"
          onClick={() => onQuizHistory(record)}
          aria-label={`${text("Xem lượt nộp")}, ${record.title}`}>{record.title}</button>
      ) : <strong>{record.title}</strong>,
    },
    { key: "status", title: text("Trạng thái"), render: (record) => <RecordStatus record={record} quiz compact /> },
    { key: "best", title: text("Điểm", "Score"), render: (quiz) => <QuizScore record={quiz}
      points={quiz.statistics.bestPoints} maxPoints={quiz.maxPoints} /> },
    { key: "due", title: text("Hạn (UTC+7)"), render: (record) => <DueDate record={record} /> },
    { key: "submitted", title: text("Lượt tính điểm (UTC+7)", "Graded submission (UTC+7)"), render: record =>
      <>{reportTime(record.submittedAt)}{!record.canceled && <CreditedMakeup result={record.official} />}</> },
    { key: "history", title: text("Lịch sử", "History"), layout: "actions", className: "progress-action-cell",
      render: record => <ProgressAction icon={History} context={record.title}
        disabled={!record.statistics.submissions} aria-haspopup="dialog" onClick={() => onQuizHistory(record)}
        label={record.statistics.submissions ? text("Xem lịch sử nộp bài", "View submission history")
          : text("Chưa có lượt nộp", "No submissions yet")} /> },
  ];
  const pagination = showQuiz ? quizPage : assignmentPage;
  if ([...report.assignments, ...report.quizzes].some(item => item.needsRefresh)) return <RefreshReport refresh={refresh} />;
  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <nav className="instructor-tabs mb-0! grid-cols-2!" aria-label={text("Nội dung tiến độ", "Progress views")}>
        {[
          ["assignments", text("Bộ thử thách"), Layers],
          ["quizzes", text("Bộ quiz", "Quizzes"), ClipboardCheck],
        ].map(([id, label, Icon]) => {
          const next = new URLSearchParams(controls.params);
          next.set("tab", id);
          if (id !== "quizzes" && requestedFilter === "submitted") next.delete("filter");
          return <InstructorLink key={id} to={`?${next}`} replace aria-current={tab === id ? "page" : undefined}>
            <Icon aria-hidden="true" />{label}
          </InstructorLink>;
        })}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        <select className="field w-auto" aria-label={text("Lọc theo trạng thái")} value={filter}
          onChange={(event) => controls.set("filter", event.target.value, true, ["quizPage"])}>
          <option value="">{text("Tất cả trạng thái", "All statuses")}</option>
          {showQuiz && <option value="submitted">{text("Đã nộp")}</option>}
          <option value="missing">{text(showQuiz ? "Chưa nộp" : "Chưa hoàn thành")}</option>
          <option value="soon">{text("Sắp đến hạn")}</option>
          <option value="overdue">{text("Quá hạn")}</option>
          <option value="canceled">{text("Đã hủy", "Canceled")}</option>
        </select>
        {[
          ["assignments", text("Bộ quá hạn", "Overdue sets"), overdueAssignments.length],
          ["quizzes", text("Quiz quá hạn", "Overdue quizzes"), overdueQuizzes.length],
        ].map(([kind, label, count]) => {
          if (!count) return null;
          const active = filter === "overdue" && tab === kind;
          return <button key={kind} className="btn-secondary" type="button" aria-pressed={active}
            onClick={() => controls.update({ filter: active ? "" : "overdue", tab: kind }, ["assignmentPage", "quizPage"])}>
            {label} <span className="progress-overdue">{count}</span>
          </button>;
        })}
      </div>
    </div>
    <section className="panel overflow-hidden">
      {showQuiz
        ? <RecordTable label={text("Quiz của sinh viên")} columns={quizColumns} rows={pagination.items}
          currentRowId={quizId}
          emptyMessage={filter === "submitted"
            ? text("Không có quiz đã nộp còn hiệu lực.", "No submitted quizzes remain after excluding cancellations.")
            : text(filter ? "Không có quiz phù hợp." : "Chưa có quiz áp dụng hoặc lượt nộp trong lớp.")} />
        : <AssignmentTable assignments={assignmentPage.items} assignmentId={assignmentId}
          deliveryCodes={deliveryCodes} filter={filter} />}
      <Pagination pagination={pagination} />
      {showQuiz && report.hasUnverifiedQuizHistory && <p className="border-t border-portal-line p-4 text-sm text-portal-muted">
        {text("Một số quiz đã đóng hoặc lưu trữ thiếu dữ liệu để xác định sinh viên này từng phải làm.")}
      </p>}
    </section>
  </>;
}

function AssignmentTable({ assignments, assignmentId, deliveryCodes, filter }) {
  const text = useText();
  const { classId, enrollmentId } = useParams();
  const path = id => studentAssignmentPath(classId, enrollmentId, id);
  const columns = [
    { key: "title", title: text("Bộ thử thách"), layout: "primary", render: ({ id, title }) =>
      <InstructorLink className="progress-student-link instructor-touch-link" to={path(id)}>
        {title}{deliveryCodes.has(id) && <span className="progress-delivery-code"> #{deliveryCodes.get(id)}</span>}
      </InstructorLink> },
    { key: "status", title: text("Trạng thái bộ", "Set status"),
      render: assignment => <RecordStatus record={assignment} compact /> },
    { key: "score", title: text("Điểm bộ", "Set score"),
      render: assignment => <strong className="tabular-nums"><QuizScore record={assignment} /></strong> },
    { key: "details", title: text("Xem", "View"), layout: "actions", className: "progress-action-cell",
      render: ({ id, title }) => <ProgressAction to={path(id)} label={text("Xem chi tiết bộ thử thách", "View challenge set")}
        context={deliveryCodes.has(id) ? `${title} #${deliveryCodes.get(id)}` : title} /> },
  ];
  return <RecordTable label={text("Bộ thử thách được giao")} columns={columns} rows={assignments}
    currentRowId={assignmentId}
    emptyMessage={text(filter ? "Không có bộ thử thách phù hợp." : "Sinh viên chưa được giao bộ thử thách.")} />;
}

export function StudentAssignmentPage() {
  const { classId, enrollmentId, assignmentId } = useParams();
  return <StudentAssignment key={`${classId}/${enrollmentId}/${assignmentId}`}
    classId={classId} enrollmentId={enrollmentId} assignmentId={assignmentId} />;
}

function StudentAssignment({ classId, enrollmentId, assignmentId }) {
  const text = useText();
  const { classData, lessonName } = useClassrooms();
  const assignmentPath = studentAssignmentPath(classId, enrollmentId, assignmentId);
  const [lessonId, setLessonId] = useState(null);
  const request = useApiDataWithErrorToast(useCallback(() =>
    loadProgressWithGrades(classId, () => getStudentAssignment(assignmentPath)), [assignmentPath, classId]), null);
  const data = request.error || request.data?.needsRefresh ? null : request.data;
  const columns = [
    { key: "item", title: text("Thuật toán", "Algorithm"), layout: "primary", render: item =>
      item.hasAttemptHistory
        ? <button type="button" aria-haspopup="dialog" onClick={() => setLessonId(item.lessonId)}
          className="progress-student-link instructor-touch-link">{lessonName(item.lessonId)}</button>
        : <strong>{lessonName(item.lessonId)}</strong> },
    { key: "status", title: text("Trạng thái"), render: item => <PracticeOutcome item={item} /> },
    { key: "score", title: text("Điểm thuật toán / 100", "Algorithm score / 100"), render: item =>
      <PracticeScore item={item} canceled={item.canceled} makeup={item.makeup} /> },
    { key: "time", title: text("Lần làm gần nhất (UTC+7)", "Latest attempt (UTC+7)"), layout: "wide", className: "tabular-nums",
      render: item => reportTime(item.latestAttemptAt ?? item.completedAt) },
    { key: "history", title: text("Lịch sử", "History"), layout: "actions", className: "progress-action-cell",
      render: item => <ProgressAction icon={History} disabled={!item.hasAttemptHistory}
        aria-haspopup="dialog" onClick={() => setLessonId(item.lessonId)} context={lessonName(item.lessonId)}
        label={item.hasAttemptHistory ? text("Xem lịch sử lượt làm", "View attempt history")
          : text("Chưa có lượt làm", "No attempts yet")} /> },
  ];
  return <div className="progress-detail mx-auto max-w-6xl">
    <StudentReportHeader classId={classId}
      className={data?.className ?? classData(classId).classroom?.name}
      title={data?.assignment.title ?? text("Bộ thử thách")} />
    <ReportLoad request={request} poll>{({ student, assignment: raw, items, book }) => {
      const assignment = reportIndex(book, classData(classId).students)(student, raw);
      if (assignment.needsRefresh) return <RefreshReport refresh={request.refresh} />;
      const rows = practiceItems(assignment.work, assignment.official, items)
        .map(item => ({ ...item, id: item.lessonId, canceled: assignment.canceled, makeup: Boolean(assignment.work.parentId) }));
      return <>
        <StudentReportCard student={student}>
          <dl className="progress-set-summary">
            <div><dt>{text("Trạng thái bộ", "Set status")}</dt><dd><RecordStatus record={assignment} /></dd></div>
            <div><dt>{text("Điểm bộ", "Set score")}</dt>
              <dd className="text-lg font-bold tabular-nums"><QuizScore record={assignment} /></dd></div>
            <div><dt>{text("Tiến độ", "Progress")}</dt>
              <dd className="instructor-progress font-semibold">
                <PracticeProgress completed={assignment.completedItems} assigned={assignment.assignedItems} showBar />
              </dd></div>
            <div><dt>{text("Hạn (UTC+7)")}</dt><dd><DueDate record={assignment} /></dd></div>
            {assignment.submittedAt && <div><dt>{text("Hoàn thành (UTC+7)")}</dt><dd>{reportTime(assignment.submittedAt)}
              {!assignment.canceled && <CreditedMakeup result={assignment.official} practice />}
            </dd></div>}
          </dl>
        </StudentReportCard>
        <div className="panel overflow-hidden"><RecordTable label={text("Mục thực hành")} columns={columns} rows={rows}
          emptyMessage={text("Bộ thử thách chưa có mục thực hành.")} /></div>
      </>;
    }}</ReportLoad>
    {lessonId && <StudentHistoryDialog name={lessonName(lessonId)}
      path={practiceHistoryPath(assignmentPath, lessonId)} onClose={() => setLessonId(null)} />}
  </div>;
}
