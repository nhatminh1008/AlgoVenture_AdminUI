import { useCallback } from "react";
import { useParams } from "react-router-dom";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { useClassrooms } from "../workspace/useClassrooms";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { ReportLoad, StudentReportCard, StudentReportHeader } from "./ProgressReporting";
import { getPracticeHistory, practiceHistoryPath, studentAssignmentPath } from "./progressService";
import { reportTime } from "./reportTime";

const attemptLabels = {
  in_progress: ["Đã bắt đầu", "Started", "record-badge-role"],
  abandoned: ["Bỏ dở", "Abandoned", "record-badge-pending"],
  timed_out: ["Hết giờ", "Timed out", "record-badge-inactive"],
  completed: ["Đã kết thúc", "Ended", "record-badge-active"],
};

export function PracticeHistoryTable({ attempts }) {
  const text = useText();
  const columns = [
    { key: "time", title: text("Thời gian (UTC+7)", "Recorded at (UTC+7)"), layout: "primary",
      className: "tabular-nums", render: row => reportTime(row.receivedAt) },
    { key: "status", title: text("Trạng thái"), render: ({ status }) => {
      const [vi, en, badge] = attemptLabels[status] ?? ["Không đủ dữ liệu", "Insufficient data", ""];
      return <span className={`record-badge ${badge}`}>{text(vi, en)}</span>;
    } },
    { key: "type", title: text("Loại lượt làm", "Attempt type"), render: row => row.supplementary
      ? text("Luyện tập bổ sung", "Supplementary practice") : text("Bài được giao", "Assigned practice") },
  ];
  return <RecordTable label={text("Lịch sử lượt làm", "Attempt history")} columns={columns} rows={attempts.items}
    emptyMessage={text("Trang này chưa có lượt làm.", "There are no attempts on this page.")} />;
}

export default function StudentPracticeHistoryPage() {
  const text = useText();
  const { classId, enrollmentId, assignmentId, lessonId } = useParams();
  const { lessonName } = useClassrooms();
  const controls = useInstructorParams("attemptPage");
  const { page } = controls;
  const path = practiceHistoryPath(studentAssignmentPath(classId, enrollmentId, assignmentId), lessonId);
  const request = useApiDataWithErrorToast(useCallback(() => getPracticeHistory(path, page), [path, page]), null);
  const algorithm = lessonName(lessonId);
  return <div className="mx-auto max-w-5xl">
    <StudentReportHeader classId={classId} className={request.data?.context.className}
      title={text(`Lịch sử lượt làm ${algorithm}`, `Attempt history for ${algorithm}`)} />
    <ReportLoad request={request}>{({ context, completedAt, attempts }) => <>
      <StudentReportCard student={context.student} context={context.assignmentTitle}>
        <dl className="progress-set-summary">
          <div><dt>{text("Hoàn thành (UTC+7)")}</dt><dd>{reportTime(completedAt)}</dd></div>
        </dl>
      </StudentReportCard>
      <section className="panel overflow-hidden">
        <PracticeHistoryTable attempts={attempts} />
        <Pagination pagination={{ ...attempts, setPage: controls.setPage }} />
      </section>
    </>}</ReportLoad>
  </div>;
}
