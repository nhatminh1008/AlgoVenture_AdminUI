import { useRef, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";
import { saveBlob } from "../../../api/apiClient";
import AdminConfirmDialog from "../../admin/AdminConfirmDialog";
import { PageHeader } from "../workspace/PageHeader";
import { useClassroomScope } from "../classrooms/useClassroomScope";
import { workPath } from "../workspace/assessmentPolicy";
import { incidentIssues } from "../workspace/recoveryPolicy";
import InstructorLink from "../workspace/InstructorLink";
import { finalGradeFile } from "./studentResultsExport";
import { useGradebook } from "./useGradebook";
import { useReportTime } from "./reportTime";

export default function ResultsExportPage() {
  const text = useText();
  const scope = useClassroomScope();
  const [busy, setBusy] = useState(false);
  return <div className="mx-auto max-w-5xl">
    <PageHeader title={text("Bảng điểm cuối", "Final grades")} />
    <section className="instructor-compact-panel panel space-y-5 p-6">
      <label className="block max-w-lg">
        <span className="field-label">{text("Lớp học")}</span>
        <select className="field" value={scope.selected} onChange={e => scope.select(e.target.value)} disabled={busy}>
          <option value="">{text("Chọn lớp học", "Choose a class")}</option>
          {scope.invalid && <option value={scope.selected}>{text("Lớp không khả dụng")}</option>}
          {scope.classes.map(item => <option key={item.id} value={item.id}>{scope.labels.get(item.id)}</option>)}
        </select>
      </label>
      {scope.classroom
        ? <ClassExport key={scope.selected} classroom={scope.classroom} busy={busy} setBusy={setBusy} />
        : <p role="status" className="text-sm text-portal-muted">{text(
          "Mỗi lớp có một tệp CSV cuối cùng. Chọn một lớp để kiểm tra điều kiện xuất.",
          "Each class has one final CSV file. Select a class to check eligibility.")}</p>}
    </section>
  </div>;
}

function ClassExport({ classroom, busy, setBusy }) {
  const text = useText();
  const toast = useActionToast();
  const reportTime = useReportTime();
  const [confirm, setConfirm] = useState(false);
  const { data, loading, error, reload } = useGradebook(classroom.id, { paused: confirm || busy });
  const inProgress = useRef(false);
  const exportedAt = data?.exportedAt || classroom.exportedAt;
  const ready = !error && !loading && !busy && data?.classId === classroom.id;
  const issues = ready && !exportedAt ? incidentIssues(data, text) : [];
  const allowed = ready && !classroom.lockedAt && data.canExport && !exportedAt && !issues.length;

  async function download(create) {
    if (inProgress.current || !ready || (create ? !allowed : !exportedAt)) return;
    inProgress.current = true;
    setBusy(true);
    setConfirm(false);
    try {
      const file = await finalGradeFile(classroom.id, create);
      saveBlob(file, `class-results-${classroom.id}.csv`);
      toast(text("Đã tải bảng điểm cuối.", "Final grades downloaded."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      // The export may have succeeded even if the response or the download failed.
      await reload();
      setBusy(false);
      inProgress.current = false;
    }
  }

  if (error) return <button className="btn-secondary" onClick={reload}>{text("Thử lại")}</button>;
  if (!data || data.classId !== classroom.id) return <p role="status">{text("Đang tải…")}</p>;
  return <>
    {exportedAt ? <>
      <h2 className="text-lg font-semibold">{text("Đã xuất bảng điểm", "Grades exported")} · {reportTime(exportedAt)} (UTC+7)</h2>
      <p className="text-sm text-portal-muted">{text("Tải lại đúng tệp đã chốt. Thay đổi sau khi xuất chỉ hiển thị trên báo cáo hiện tại.",
        "Download the original file. Changes after export appear only in live reports.")}</p>
    </> : <>
      <p>{text("Sĩ số", "Class size")} · {data.students.length} &nbsp; {text("Số đợt giao", "Assessments")} · {data.works.length}</p>
      <p className="text-sm text-portal-muted">{text("Hoàn tất mọi đợt giao và đợt bù trước khi xuất. Sau khi xuất, lớp kết thúc đánh giá và chỉ tải lại được bản gốc.",
        "Finish every assessment and makeup before exporting. Export ends assessment for this class. You can download the original file again.")}</p>
      {(classroom.lockedAt || (data.blocker && !issues.length)) && <p className="text-amber-800" role="status">{classroom.lockedAt
        ? text("Lớp đang khóa kỹ thuật.", "This classroom is temporarily locked.") : text(data.blocker)}</p>}
      {issues.length > 0 && <section role="status" className="space-y-2">
        <h2 className="font-semibold">{text("Cần xử lý sự cố trước khi xuất", "Resolve incidents before exporting")}</h2>
        <ul>{issues.map(({ id, title, action }, index) => <li key={index} className="wrap-anywhere">
          <InstructorLink className="underline" to={workPath(classroom.id, id)}>{title}</InstructorLink> · {action}
        </li>)}</ul>
      </section>}
    </>}
    <div className="flex flex-wrap gap-3">
      <InstructorLink className="btn-secondary" to={workPath(classroom.id)}>
        <FileSpreadsheet size={16} />{text("Xem bảng điểm hiện tại", "View current grades")}
      </InstructorLink>
      {!exportedAt && <button type="button" className="btn-secondary" disabled={!ready} onClick={reload}>
        {text("Kiểm tra lại điều kiện xuất", "Check export eligibility again")}
      </button>}
      <button className="btn-primary" type="button" disabled={exportedAt ? !ready : !allowed}
        onClick={() => exportedAt ? void download(false) : setConfirm(true)}>
        <Download size={16} />{busy ? text("Đang tải…") : exportedAt
          ? text("Tải bản đã xuất", "Download original") : text("Chốt và xuất CSV", "Finalize and export CSV")}
      </button>
    </div>
    {confirm && allowed && <AdminConfirmDialog title={text("Chốt bảng điểm cuối?", "Finalize grades?")}
      confirmLabel={text("Chốt và xuất CSV", "Finalize and export CSV")} busy={busy}
      onConfirm={() => void download(true)} onClose={() => setConfirm(false)}>
      <p className="font-semibold">{classroom.name} · {classroom.id}</p>
      <p>{text("Sau khi xuất, không thể giao thêm bài, gia hạn, cấp lượt thay thế hoặc tổ chức bù. Tệp này không thể thay đổi.",
        "After export, new assessments, extensions, replacement attempts and makeups are disabled. The file cannot be changed.")}</p>
    </AdminConfirmDialog>}
  </>;
}
