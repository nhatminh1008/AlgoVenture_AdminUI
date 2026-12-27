import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { useLayoutEffect, useRef, useState } from "react";
import { Download, FileDown, FileSpreadsheet, Braces } from "lucide-react";
import { PageHeader } from "../workspace/PageHeader";
import ClassroomFilter from "../classrooms/ClassroomFilter";
import { classroomLabels } from "../classrooms/classroomLabels";
import { useClassroomScope } from "../classrooms/useClassroomScope";
import { downloadFile, exportPreview, loadStudentResults } from "./studentResultsExport";

export default function ResultsExportPage() {
  const text = useText();
  const toast = useActionToast();
  const scope = useClassroomScope();
  const [format, setFormat] = useState("CSV");
  const [exporting, setExporting] = useState(false);
  const [lastExport, setLastExport] = useState(null);
  const [emptyReport, setEmptyReport] = useState(null);
  // A focus refresh may replace the roster while the export request is in flight.
  const currentClasses = useRef(scope.classes);
  useLayoutEffect(() => { currentClasses.current = scope.classes; }, [scope.classes]);
  const preview = exportPreview(scope, format, lastExport, emptyReport);
  const classLabel = preview.classroom && classroomLabels(scope.classes.map(item =>
    item.id === scope.selected ? preview.classroom : item), text).get(scope.selected);

  async function handleExport() {
    if (exporting || scope.invalid) return;
    setExporting(true);
    try {
      let snapshot;
      const content = await loadStudentResults(scope.selected, format, text, report => {
        snapshot = report;
        setEmptyReport(report.count === 0 ? { ...report, classes: currentClasses.current } : null);
      });
      if (format === "CSV") downloadFile(content, "class-results.csv");
      else downloadFile(content, "class-results.json", "application/json");
      setLastExport({ ...snapshot, format });
      toast(text("Đã tải báo cáo."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={text("Xuất kết quả")} />
      <div className="instructor-export">
        <fieldset disabled={exporting} className="instructor-compact-panel panel space-y-6 p-6 sm:p-8">
          <div>
            <p className="field-label">{text("Lớp học")}</p>
            <ClassroomFilter scope={scope} />
          </div>
          <fieldset>
            <legend className="field-label">{text("Định dạng tệp")}</legend>
            <div className="instructor-export-formats flex gap-4">
              {["CSV", "JSON"].map((value) => (
                <label
                  key={value}
                  className={`instructor-export-format flex cursor-pointer items-center gap-2 rounded-lg border px-5 py-3 text-sm ${format === value ? "border-portal-purple bg-portal-lavender text-portal-ink" : "border-slate-200"}`}
                >
                  <input
                    type="radio"
                    name="format"
                    className="accent-portal-purple"
                    checked={format === value}
                    onChange={() => setFormat(value)}
                  />
                  {value === "CSV" ? <FileSpreadsheet size={21} /> : <Braces size={21} />}{value}
                </label>
              ))}
            </div>
          </fieldset>
          {(!preview.count || scope.invalid) && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">{scope.invalid ? text("Lớp không khả dụng.") : text("Chưa có dữ liệu để xuất.")}</p>}
          <button
            type="button"
            className="btn-primary w-full"
            disabled={scope.invalid}
            onClick={handleExport}
          >
            <Download size={17} />
            {exporting ? text("Đang tải kết quả…") : `${text("Tải báo cáo")} ${format}`}
          </button>
        </fieldset>
        <aside className="instructor-export-preview">
          <FileDown size={36} strokeWidth={1.5} />
          <h2>class-results.{format.toLowerCase()}</h2>
          <p aria-live="polite">{preview.exported
            ? text("Lần xuất thành công gần nhất", "Last successful export")
            : text("Xem trước", "Preview")}</p>
          <dl>
            <div><dt>{text(scope.classroom ? "Sinh viên" : "Lượt ghi danh theo lớp")}</dt><dd>{preview.count}</dd></div>
            <div>
              <dt>{text("Lớp học")}</dt>
              {scope.classroom
                ? <dd className="wrap-anywhere text-lg!">{classLabel}</dd>
                : <dd>{scope.invalid ? 0 : preview.classCount}</dd>}
            </div>
          </dl>
          {preview.previousCount != null && <p className="mb-4 text-sm text-portal-muted">
            {text("Số dòng trong lần xuất thành công gần nhất", "Rows in the last successful export")} · {preview.previousCount}
          </p>}
          <div className="instructor-export-columns">{["Họ tên", "Email", "Lớp học", "Mã lớp học", "Điểm quiz", "Quiz đã nộp", "Mục thực hành", "Tiến độ"].map((label) => <span key={label}>{text(label)}</span>)}</div>
        </aside>
      </div>
    </div>
  );
}
