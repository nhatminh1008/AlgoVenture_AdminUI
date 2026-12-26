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
import { useReportTime } from "./reportTime";

const attemptLabels = {
  in_progress: ["Đã bắt đầu", "Started"],
  abandoned: ["Bỏ dở", "Abandoned"],
  timed_out: ["Hết giờ", "Timed out"],
  completed: ["Đã kết thúc lượt", "Attempt ended"],
};

export default function StudentPracticeHistoryPage() {
  const text = useText();
  const reportTime = useReportTime();
  const { classId, enrollmentId, assignmentId, lessonId } = useParams();
  const { lessonName } = useClassrooms();
  const controls = useInstructorParams("attemptPage");
  const { page } = controls;
  const path = practiceHistoryPath(studentAssignmentPath(classId, enrollmentId, assignmentId), lessonId);
  const request = useApiDataWithErrorToast(useCallback((signal) => getPracticeHistory(path, page, signal), [path, page]), null);
  const title = text("Lịch sử lượt làm", "Attempt history");
  const columns = [
    { key: "time", title: text("Ghi nhận lúc (UTC+7)", "Recorded at (UTC+7)"), layout: "primary", render: row => reportTime(row.receivedAt) },
    { key: "status", title: text("Trạng thái"), render: row => text(...(attemptLabels[row.status] ?? ["Không đủ dữ liệu", "Insufficient data"])) },
    { key: "type", title: text("Loại lượt làm", "Attempt type"), render: row => row.supplementary
      ? text("Luyện tập bổ sung", "Supplementary practice") : text("Bài được giao", "Assigned practice") },
  ];
  return <div className="mx-auto max-w-5xl">
    <StudentReportHeader classId={classId} className={request.data?.context.className} title={`${title} · ${lessonName(lessonId)}`} />
    <ReportLoad request={request}>{({ context, completedAt, attempts }) => <>
      <StudentReportCard student={context.student} context={context.assignmentTitle}>
        <p>{text("Hoàn thành (UTC+7)")} · {reportTime(completedAt)}</p>
      </StudentReportCard>
      <section className="panel overflow-hidden">
        <RecordTable label={title} columns={columns} rows={attempts.items}
          emptyMessage={text("Trang này chưa có lượt làm.", "There are no attempts on this page.")} />
        <Pagination pagination={{ ...attempts, setPage: controls.setPage }} />
      </section>
    </>}</ReportLoad>
  </div>;
}
