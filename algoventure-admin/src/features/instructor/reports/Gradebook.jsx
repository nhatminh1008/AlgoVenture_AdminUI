import { completionLabel, gradeExplanation, gradeRows, practiceItems, scoreDistribution, stageProgress } from "./gradeSummary";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import { useClassrooms } from "../workspace/useClassrooms";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { scoreLabel, withAnswerVisibility, workActions, workPath } from "../workspace/assessmentPolicy";
import InstructorLink from "../workspace/InstructorLink";
import { useReportDeadline, useReportTime } from "./reportTime";
import WorkActionDialog from "./WorkActionDialog";
import PracticeStatistics from "./AttemptStatistics";
import { IncidentStages, MakeupInfo, ReplacementStages } from "./RecoveryControls";
import { CreditedMakeup } from "./ProgressReporting";
import RecordTable from "../../../shared/components/RecordTable";
import { usePagination } from "../../../shared/hooks/usePagination";
import Pagination from "../../../shared/components/Pagination";
import { StudentSearch } from "./StudentProgressLinks";
import { filterStudents } from "./filterStudents";

const actions = {
  incident: ["Sự cố kết quả", "Result incidents"],
  close: ["Đóng bài", "Close assessment"], cancel: ["Hủy bài", "Cancel assessment"],
  recipients: ["Giao bổ sung", "Add recipients"], extend: ["Gia hạn", "Extend deadline"],
  replacement: ["Cấp lượt thay thế", "Replace attempt"], makeup: ["Tạo đợt bù", "Create makeup"],
  publish: ["Công bố đáp án", "Publish answers"], withdraw: ["Thu hồi đáp án", "Withdraw answers"],
  archive: ["Lưu trữ bài", "Archive work"], restore: ["Khôi phục bài", "Restore work"],
};

const statuses = {
  Active: ["Đang giao", "Open"], Published: ["Đang giao", "Open"], Closed: ["Đã đóng", "Closed"],
  Canceled: ["Đã hủy", "Canceled"],
};

export default function Gradebook({ classroom, request, members, refreshRoster }) {
  const text = useText();
  const controls = useInstructorParams("gradesPage");
  if (!request.data && request.error) return <button className="btn-secondary" onClick={request.reload}>{text("Thử lại")}</button>;
  if (!request.data || request.data.classId !== classroom.id) return <p role="status">{text("Đang tải…")}</p>;
  return <GradebookContent members={members} request={request} classroom={classroom} controls={controls} refreshRoster={refreshRoster} />;
}

function GradebookContent({ request, classroom, controls, members, refreshRoster }) {
  const text = useText();
  const locale = useLocale();
  const reportTime = useReportTime();
  const reportDeadline = useReportDeadline();
  const { classData, lessonName, recordAnswerVisibility } = useClassrooms();
  const { data, loading, reload, error } = request;
  const { students, works } = data;
  const { params, update } = controls;
  const query = params.get("gradesQuery") ?? "";
  const workId = params.get("workId");
  const action = params.get("action");
  const work = works.find(item => item.id === workId);
  const roster = classData(classroom.id);
  const unavailable = new Set(members.filter(row => row.unavailable || row.locked).map(row => row.userId));
  const record = work && (work.kind === "quiz" ? roster.quizzes : roster.assignments).find(item => item.id === work.id);
  const allowed = work ? workActions({ ...classroom, exportedAt: data.exportedAt || classroom.exportedAt }, work, record) : [];
  const rows = gradeRows(data, work);
  const pagination = usePagination(filterStudents(rows, query), classroom.id, controls);
  const completed = rows.reduce((sum, row) => sum + row.done, 0);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const distribution = scoreDistribution(rows);
  const showDistribution = work && work.status !== "Canceled" && Boolean(distribution.measured);
  const columns = [
    { key: "name", title: text("Sinh viên"), layout: "primary", render: row => <><strong>{row.name}</strong>
      <p className="text-xs text-portal-muted">{row.email}</p></> },
    ...(work ? [
      { key: "completed", title: text("Trạng thái"), render: row => row.result
        ? row.result.completed ? text("Đã hoàn thành", "Completed") : text("Chưa hoàn thành", "Incomplete") : "—" },
      { key: "score", title: text("Điểm / 100", "Score / 100"), render: row => scoreLabel(row.result?.score, locale) },
      ...(work.kind === "practice" ? [{ key: "stages", title: text("Tiến độ chặng", "Stage progress"), render: row => {
        const counts = stageProgress(work, row.result);
        return counts.total && work.status !== "Canceled" ? <details>
          <summary className="cursor-pointer">{counts.completed}/{counts.lessons} {text("thuật toán", "algorithms")} · {counts.passed}/{counts.total} {text("chặng", "stages")}</summary>
          {practiceItems(work, row.result).map(({ lessonId, score, stages }) => <p key={lessonId} className="mt-1 text-xs">
            <strong>{lessonName(lessonId)} · {scoreLabel(score, locale)}</strong>{" · "}
            {stages.map(level => `#${level.stage} (${scoreLabel(level.score, locale)})`).join(" · ")}
          </p>)}
        </details> : "—";
      } }] : []),
      { key: "reason", title: text("Lý do", "Reason"), render: row => <>
        {work.status !== "Canceled" && row.result?.verifyingMakeupId
          ? <InstructorLink className="underline" to={workPath(classroom.id, row.result.verifyingMakeupId, "incident")}>
            {gradeExplanation(row.result, false, text)}
          </InstructorLink>
          : gradeExplanation(row.result, work.status === "Canceled", text) || "—"}
        {work.status !== "Canceled" && <><IncidentStages result={row.result} /><ReplacementStages result={row.result} /></>}
      </> },
      { key: "submitted", title: text("Nộp lúc (UTC+7)", "Submitted (UTC+7)"), render: row => <>
        {reportTime(row.result?.submittedAt)}
        {work.status !== "Canceled" && <CreditedMakeup result={row.result} results={row.results} practice={work.kind === "practice"} />}
      </> },
      { key: "due", title: text("Hạn (UTC+7)"), render: row => reportDeadline(row.result) },
    ] : [
      { key: "progress", title: text("Tiến độ", "Progress"), render: row => completionLabel(row.done, row.total, locale) },
      { key: "quiz", title: text("Điểm quiz trung bình", "Quiz average"), render: row => scoreLabel(row.quizAverage, locale) },
      { key: "practice", title: text("Điểm bộ trung bình", "Challenge average"), render: row => scoreLabel(row.practiceAverage, locale) },
    ]),
  ];

  const chooseWork = id => update({ workId: id, action: "", gradesQuery: "" }, ["gradesPage"]);
  function recordAnswerChange(saved) {
    // The successful PUT is authoritative even if either follow-up GET fails.
    recordAnswerVisibility(saved);
    request.setData(book => book?.classId === classroom.id
      ? { ...book, works: withAnswerVisibility(book.works, saved) } : book);
  }
  return <div className="space-y-4">
    <section className="panel space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{text("Bảng điểm hiện tại", "Current grades")}</h2>
        <InstructorLink className="btn-secondary" to={`/instructor/export?${new URLSearchParams({ classId: classroom.id })}`}>
          {data.exportedAt ? text("Tải bảng điểm đã chốt", "Download final grades") : text("Xuất bảng điểm cuối", "Export final grades")}
        </InstructorLink>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-amber-800">
        {text("Chưa cập nhật được bảng điểm. Đang hiển thị dữ liệu lần trước.", "Refresh failed. Showing previous grades.")}
        <button className="btn-secondary" type="button" disabled={loading} onClick={request.refresh}>{text("Thử lại")}</button>
      </div>}
      <label className="block"><span className="field-label">{text("Đợt giao", "Assessment")}</span>
        <select className="field" value={workId ?? ""} onChange={e => chooseWork(e.target.value)}>
          <option value="">{text("Tổng hợp cả lớp", "Class summary")}</option>
          {workId && !work && <option value={workId}>{text("Bài không khả dụng", "Unavailable assessment")}</option>}
          {works.map((item, index) => <option key={item.id} value={item.id}>
            {index + 1}. {item.title} · #{item.id.slice(-8)} · {item.kind === "quiz" ? "Quiz" : text("Bộ thử thách", "Challenge set")}
            {item.parentId && text(" · Bù", " · Makeup")} · {item.archivedAt && item.status !== "Canceled" ? text("Đã lưu trữ") : text(...(statuses[item.status] ?? [item.status]))}
            {item.dueAt && ` · ${text("Hạn (UTC+7)", "Due (UTC+7)")} ${reportDeadline(item)}`}
          </option>)}
        </select>
      </label>
      <p className="text-sm text-portal-muted">
        {text("Sĩ số", "Class size")} · {students.length}
        {work && <> &nbsp; {text("Người nhận còn trong lớp", "Current class recipients")} · {rows.length}</>}
        &nbsp; {text("Đã hoàn thành", "Completed")} · {completionLabel(completed, total, locale)}
      </p>
      {!work && !workId && <p className="text-sm">{text("Trung bình lớp", "Class averages")} · Quiz {scoreLabel(data.quizAverage, locale)}
        &nbsp; {text("Bộ thử thách", "Challenge sets")} {scoreLabel(data.practiceAverage, locale)}</p>}
      {showDistribution && <details>
        <summary className="cursor-pointer text-sm font-semibold">{text("Trung bình", "Average")} · {scoreLabel(distribution.average, locale)}/100
          &nbsp; · {text("Phân bố điểm", "Score distribution")} ({distribution.measured})</summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-5">
          {distribution.bins.map((count, index) => <div key={index} className="rounded-lg border border-portal-line px-3 py-2 text-sm">
            <div className="flex justify-between"><span>{index * 20}–{index === 4 ? "100" : `<${(index + 1) * 20}`}</span><b>{count}</b></div>
            <progress className="w-full accent-portal-purple" value={count} max={distribution.measured} />
          </div>)}
        </div>
      </details>}
      {work?.kind === "practice" && work.status !== "Canceled" &&
        <PracticeStatistics key={work.id} book={data} workId={work.id} />}
      {work?.kind === "quiz" && record && work.status !== "Canceled" &&
        <InstructorLink className="instructor-touch-link text-sm font-semibold text-portal-purple-strong"
          to={`/instructor/classes/${classroom.id}/quizzes/${work.id}?tab=questions`}>
          {text("Thống kê bài nộp và từng câu hỏi", "Submission and question statistics")}
        </InstructorLink>}
      {work && <MakeupInfo classId={classroom.id} work={work} works={works} />}
      {work?.kind === "quiz" && work.status === "Closed" &&
        typeof (work.answersPublished ?? record?.answersPublished) === "boolean" &&
        <p className="text-sm font-semibold" role="status">
          {(work.answersPublished ?? record?.answersPublished)
            ? text("Đáp án đang công bố", "Answers are visible")
            : text("Đáp án đang ẩn", "Answers are hidden")}
        </p>}
      {work?.reason && <p className="wrap-anywhere text-sm">{text("Lý do", "Reason")} · {work.reason}</p>}
      {work?.blocker && !work.canClose && <p className="text-sm text-amber-800">{text(work.blocker)}</p>}
      {allowed.length > 0 && <div className="flex flex-wrap gap-2">{allowed.map(name => <button type="button" key={name}
        className={name === "cancel" ? "btn-row-action btn-row-action-danger" : "btn-secondary"} disabled={loading || Boolean(error)}
        onClick={() => controls.set("action", name)}>{text(...actions[name])}</button>)}</div>}
      {action && allowed.includes(action) && <WorkActionDialog
        key={work.id + action} classroom={classroom} work={work} record={record} students={students.map(row => ({ ...row, unavailable: unavailable.has(row.userId) }))}
        works={works} action={action} title={text(...actions[action])} refreshing={loading || Boolean(error)}
        onAnswerChange={recordAnswerChange}
        onClose={() => controls.set("action", "")} reload={() => Promise.all([reload(), refreshRoster()])} />}
      {action && !allowed.includes(action) && <div role="alert" className="flex items-center gap-2">
        {text("Thao tác này không còn khả dụng.", "This action is no longer available.")}
        <button type="button" className="btn-secondary" onClick={() => controls.set("action", "")}>{text("Quay lại", "Back")}</button>
      </div>}
    </section>
    {(!workId || work) && <section className="panel overflow-hidden">
      <StudentSearch query={query} onQuery={value => controls.set("gradesQuery", value, true)} />
      <RecordTable label={text("Bảng điểm hiện tại", "Current grades")} columns={columns} rows={pagination.items}
        emptyMessage={text("Không tìm thấy sinh viên phù hợp.")} />
      <Pagination pagination={pagination} />
    </section>}
  </div>;
}
