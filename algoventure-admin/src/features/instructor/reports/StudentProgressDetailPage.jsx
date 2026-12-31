import { dueSoon, practiceItems, reportIndex } from "./gradeSummary";
import { useCallback, useMemo } from "react";
import { useParams } from "react-router-dom";
import { ClipboardCheck, Layers } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useClassrooms } from "../workspace/useClassrooms";
import InstructorLink from "../workspace/InstructorLink";
import { CreditedMakeup, DueDate, PracticeOutcome, PracticeProgress, PracticeScore, QuizScore, RecordStatus, RefreshReport, ReportLoad, StudentReportCard, StudentReportHeader } from "./ProgressReporting";
import { useReportTime } from "./reportTime";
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

function isOverduePracticeItem(item) {
  return !item.completedAt && item.status !== "COMPLETED";
}

async function loadPracticeDetails(path, assignments) {
  const details = await Promise.all(assignments.map(({ id }) =>
    getStudentAssignment(`${path}/assignments/${encodeURIComponent(id)}`)));
  return Object.fromEntries(details.map(({ assignment, items }) => [assignment.id, items]));
}

export default function StudentProgressDetailPage() {
  const { classId, enrollmentId } = useParams();
  return <StudentProgressDetail key={`${classId}/${enrollmentId}`} classId={classId} enrollmentId={enrollmentId} />;
}

function StudentProgressDetail({ classId, enrollmentId }) {
  const text = useText();
  const { classData } = useClassrooms();
  const path = studentProgressPath(classId, enrollmentId);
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
        <StudentReport report={data} path={path} roster={classData(classId).students} refresh={request.refresh} />
      </>}
    </ReportLoad>
  </div>;
}

function StudentReport({ report: data, path, roster, refresh }) {
  const report = useMemo(() => {
    const bind = reportIndex(data.book, roster);
    const linked = item => bind(data.student, item);
    return { ...data, assignments: data.assignments.map(linked), quizzes: data.quizzes.map(linked) };
  }, [data, roster]);
  const reportTime = useReportTime();
  const text = useText();
  const controls = useInstructorParams("assignmentPage");
  const requestedFilter = controls.params.get("filter");
  const overdueAssignments = useMemo(() =>
    report.assignments.filter((record) => matches(record, "overdue")), [report.assignments]);
  const needsOverdueDetails = !report.assignmentItems && overdueAssignments.length > 0;
  const overdueDetails = useApiDataWithErrorToast(useCallback(() =>
    needsOverdueDetails ? loadPracticeDetails(path, overdueAssignments) : null,
  [needsOverdueDetails, overdueAssignments, path]), null);
  const practiceDetails = report.assignmentItems ?? overdueDetails.data;
  const overdueItems = Object.fromEntries(overdueAssignments.map(({ id, work, official }) =>
    [id, practiceItems(work, official, practiceDetails?.[id]).filter(isOverduePracticeItem)]));
  const overduePracticeCount = Object.values(overdueItems).reduce((count, items) => count + items.length, 0);
  const overdueQuizzes = report.quizzes.filter((record) => matches(record, "overdue"));
  const overdueCount = overduePracticeCount + overdueQuizzes.length;
  const overdueDetailsPending = needsOverdueDetails && !practiceDetails;
  const defaultTab = requestedFilter === "overdue" && !overdueDetailsPending && !overduePracticeCount && overdueQuizzes.length > 0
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
    ? overdueAssignments.filter(({ id }) => overdueItems[id].length > 0)
    : report.assignments.filter((record) => matches(record, filter));
  const matchingQuizzes = filter === "overdue" ? overdueQuizzes : report.quizzes.filter((record) => matches(record, filter));
  const assignmentPage = usePagination(prioritize(matchingAssignments, assignmentId), filter, controls);
  const quizPage = usePagination(prioritize(matchingQuizzes, quizId), filter, quizControls);
  const quizColumns = [
    {
      key: "title", title: text("Bài trắc nghiệm", "Quiz"), layout: "primary",
      render: (record) => record.statistics.submissions > 0 ? (
        <InstructorLink className="instructor-touch-link font-semibold underline underline-offset-2"
          to={`${path}/quizzes/${encodeURIComponent(record.id)}`}
          aria-label={`${text("Xem lượt nộp")} · ${record.title}`}>{record.title}</InstructorLink>
      ) : <strong>{record.title}</strong>,
    },
    { key: "status", title: text("Trạng thái"), render: (record) => <RecordStatus record={record} quiz compact /> },
    { key: "best", title: text("Điểm", "Score"), render: (quiz) => <QuizScore record={quiz}
      points={quiz.statistics.bestPoints} maxPoints={quiz.maxPoints} /> },
    { key: "due", title: text("Hạn (UTC+7)"), render: (record) => <DueDate record={record} /> },
    { key: "submitted", title: text("Lượt tính điểm (UTC+7)", "Graded submission (UTC+7)"), render: record =>
      <>{reportTime(record.submittedAt)}{!record.canceled && <CreditedMakeup result={record.official} />}</> },
  ];
  const pagination = showQuiz ? quizPage : assignmentPage;
  const overdueTab = (showQuiz ? overdueQuizzes.length : overduePracticeCount) > 0 ? tab
    : overduePracticeCount > 0 ? "assignments" : "quizzes";
  const renderAssignments = () => <AssignmentPracticeTable assignments={assignmentPage.items}
    assignmentItems={filter === "overdue" ? overdueItems : report.assignmentItems}
    path={path} filter={filter} assignmentId={assignmentId} />;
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
        {!overdueDetailsPending && overdueCount > 0 && <button className="btn-secondary" type="button" aria-pressed={filter === "overdue"}
          onClick={() => controls.update({
            filter: filter === "overdue" ? "" : "overdue", tab: filter === "overdue" ? tab : overdueTab,
          }, ["assignmentPage", "quizPage"])}>
          {text("Bài quá hạn")} <span className="progress-overdue">{overdueCount}</span>
        </button>}
      </div>
    </div>
    <section className="panel overflow-hidden">
      {showQuiz
        ? <RecordTable label={text("Quiz của sinh viên")} columns={quizColumns} rows={pagination.items}
          currentRowId={quizId}
          emptyMessage={filter === "submitted"
            ? text("Không có quiz đã nộp còn hiệu lực.", "No submitted quizzes remain after excluding cancellations.")
            : text(filter ? "Không có quiz phù hợp." : "Chưa có quiz áp dụng hoặc lượt nộp trong lớp.")} />
        : filter === "overdue" && overdueDetailsPending
          ? <ReportLoad request={overdueDetails}>{renderAssignments}</ReportLoad>
          : renderAssignments()}
      <Pagination pagination={pagination} />
      {showQuiz && report.hasUnverifiedQuizHistory && <p className="border-t border-portal-line p-4 text-sm text-portal-muted">
        {text("Một số quiz đã đóng hoặc lưu trữ thiếu dữ liệu để xác định sinh viên này từng phải làm.")}
      </p>}
    </section>
  </>;
}

function AssignmentPracticeTable({ assignments, assignmentItems, path, filter, assignmentId }) {
  const text = useText();
  const reportTime = useReportTime();
  const { lessonName } = useClassrooms();
  const needsPracticeDetails = !assignmentItems && assignments.length > 0;
  const request = useApiDataWithErrorToast(useCallback(() =>
    needsPracticeDetails ? loadPracticeDetails(path, assignments) : null,
  [assignments, needsPracticeDetails, path]), null);

  const columns = [
    { key: "assignment", title: text("Bộ thử thách"), layout: "primary", render: ({ assignment }) => <><strong>{assignment.title}</strong><RecordStatus record={assignment} compact /><QuizScore record={assignment} />
      <div className="text-xs text-portal-muted"><PracticeProgress record={assignment} /></div></> },
    { key: "item", title: text("Mục thực hành"), layout: "wide",
      render: ({ assignment, item }) => item ? <PracticeItemLink item={item}
        name={lessonName(item.lessonId)} path={`${path}/assignments/${encodeURIComponent(assignment.id)}`} />
        : text("Bộ thử thách chưa có mục thực hành.") },
    { key: "status", title: text("Trạng thái"), render: ({ item }) => <PracticeOutcome item={item} /> },
    { key: "score", title: text("Điểm thuật toán / 100", "Algorithm score / 100"), render: ({ item, assignment }) =>
      <PracticeScore item={item} canceled={assignment.canceled} /> },
    { key: "latestAttemptAt", title: text("Lần làm gần nhất (UTC+7)", "Latest attempt (UTC+7)"),
      render: ({ item }) => reportTime(item?.latestAttemptAt ?? item?.completedAt) },
    { key: "due", title: text("Hạn (UTC+7)"), render: ({ assignment }) => <DueDate record={assignment} /> },
  ];

  function renderTable(itemsByAssignment) {
    const rows = assignments.flatMap((assignment) => {
      const items = filter === "overdue" ? itemsByAssignment[assignment.id] ?? []
        : practiceItems(assignment.work, assignment.official, itemsByAssignment[assignment.id]);
      if (!items.length && filter !== "overdue") return [{ id: assignment.id, assignment }];
      const visibleItems = filter === "missing" ? items.filter(item => !item.completedAt && item.status !== "COMPLETED") : items;
      return visibleItems.map((item) => ({ id: `${assignment.id}/${item.lessonId}`, assignment, item }));
    });
    const currentRow = rows.find(({ assignment }) => assignment.id === assignmentId);
    return <RecordTable label={text("Bộ thử thách được giao")} columns={columns} rows={rows}
      currentRowId={currentRow?.id}
      emptyMessage={filter === "overdue" ? text("Không có mục thực hành quá hạn phù hợp.", "No matching overdue practice items.")
        : text(filter ? "Không có bộ thử thách phù hợp." : "Sinh viên chưa được giao bộ thử thách.")} />;
  }

  return needsPracticeDetails
    ? <ReportLoad request={request}>{renderTable}</ReportLoad>
    : renderTable(assignmentItems ?? {});
}

export function StudentAssignmentPage() {
  const { classId, enrollmentId, assignmentId } = useParams();
  return <StudentAssignment key={`${classId}/${enrollmentId}/${assignmentId}`}
    classId={classId} enrollmentId={enrollmentId} assignmentId={assignmentId} />;
}

function PracticeItemLink({ item, name, path }) {
  return item.hasAttemptHistory ? <InstructorLink to={practiceHistoryPath(path, item.lessonId)}
    className="instructor-touch-link font-semibold underline underline-offset-2">{name}</InstructorLink> : name;
}

function StudentAssignment({ classId, enrollmentId, assignmentId }) {
  const reportTime = useReportTime();
  const text = useText();
  const { classData, lessonName } = useClassrooms();
  const assignmentPath = studentAssignmentPath(classId, enrollmentId, assignmentId);
  const request = useApiDataWithErrorToast(useCallback(() =>
    loadProgressWithGrades(classId, () => getStudentAssignment(assignmentPath)), [assignmentPath, classId]), null);
  const data = request.error || request.data?.needsRefresh ? null : request.data;
  const columns = [
    { key: "item", title: text("Mục thực hành"), layout: "primary", render: item => <strong>
      <PracticeItemLink item={item} name={lessonName(item.lessonId)} path={assignmentPath} />
    </strong> },
    { key: "status", title: text("Trạng thái"), render: item => <PracticeOutcome item={item} /> },
    { key: "score", title: text("Điểm thuật toán / 100", "Algorithm score / 100"), render: item =>
      <PracticeScore item={item} canceled={item.canceled} /> },
    { key: "time", title: text("Lần làm gần nhất (UTC+7)", "Latest attempt (UTC+7)"),
      render: item => reportTime(item.latestAttemptAt ?? item.completedAt) },
  ];
  return <div className="mx-auto max-w-5xl">
    <StudentReportHeader classId={classId}
      className={data?.className ?? classData(classId).classroom?.name}
      title={data?.assignment.title ?? text("Bộ thử thách")} />
    <ReportLoad request={request} poll>{({ student, assignment: raw, items, book }) => {
      const assignment = reportIndex(book, classData(classId).students)(student, raw);
      if (assignment.needsRefresh) return <RefreshReport refresh={request.refresh} />;
      const rows = practiceItems(assignment.work, assignment.official, items)
        .map(item => ({ ...item, id: item.lessonId, canceled: assignment.canceled }));
      return <>
        <StudentReportCard student={student}>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div><span className="text-portal-muted">{text("Hạn (UTC+7)")}</span><div><DueDate record={assignment} /></div></div>
            <RecordStatus record={assignment} />
            <strong>{text("Điểm bộ", "Set score")} · <QuizScore record={assignment} /></strong>
            <strong><PracticeProgress record={assignment} /></strong>
            {assignment.submittedAt && <span>{text("Hoàn thành (UTC+7)")} · {reportTime(assignment.submittedAt)}
              {!assignment.canceled && <CreditedMakeup result={assignment.official} practice />}
            </span>}
          </div>
        </StudentReportCard>
        <div className="panel overflow-hidden"><RecordTable label={text("Mục thực hành")} columns={columns} rows={rows}
          emptyMessage={text("Bộ thử thách chưa có mục thực hành.")} /></div>
      </>;
    }}</ReportLoad>
  </div>;
}
