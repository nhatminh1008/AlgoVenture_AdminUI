import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import { useCallback, useState } from "react";
import { Lock, LockOpen, Users } from "lucide-react";
import { listClassrooms, setClassroomLocked } from "./adminClassroomService";
import AdminConfirmDialog from "../AdminConfirmDialog";
import ClassroomDetailsPanel from "./ClassroomDetailsPanel";
import { AdminPageHeader } from "../AdminPageHeader";
import RecordTable from "../../../shared/components/RecordTable";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { getLevel } from "../../../shared/curriculum/curriculumCatalog";

export default function AdminClassroomsPage() {
  const text = useText();
  const toast = useActionToast();
  const [page, setPage] = useState(0);
  const load = useCallback(() => listClassrooms(page), [page]);
  const classes = useApiDataWithErrorToast(load, { items: [], pages: 0 });
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const selected = classes.data.items.find(({ id }) => id === selectedClassId);

  async function changeLock() {
    if (isSubmitting || !confirmation) return;
    const classroom = confirmation;
    const locked = !classroom.lockedAt;
    setIsSubmitting(true);
    try {
      const updated = await setClassroomLocked(classroom.id, locked);
      setConfirmation(null);
      classes.setData((data) => ({
        ...data, items: data.items.map((row) => row.id === updated.id ? { ...row, ...updated, lockedAt: updated.lockedAt } : row),
      }));
      toast(locked ? text("Đã khóa tạm lớp.", "Classroom temporarily locked.") : text("Đã mở khóa kỹ thuật.", "Technical lock removed."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setIsSubmitting(false);
    }
  }

  const pagination = { page, setPage, pages: classes.data.pages };
  const columns = [
    {
      key: "name", title: text("Lớp học"), layout: "primary",
      render: (classroom) => <>
        {classroom.name}
        {classroom.lockedAt && <small className="block text-amber-800">{text("Đang khóa kỹ thuật", "Technical lock")}</small>}
        {classroom.archivedAt && <small className="block text-slate-500">{text("Đã lưu trữ", "Archived")}</small>}
      </>,
    },
    { key: "level", title: text("Cấp độ"), render: (classroom) => text(getLevel(classroom.level)?.label ?? classroom.level) },
    {
      key: "instructor", title: text("Giảng viên"),
      render: (classroom) => classroom.instructorName ?? text("Giảng viên chưa xác định", "Unknown instructor"),
    },
    {
      key: "actions", title: text("Thao tác"), layout: "actions",
      render: (classroom) => (
        <div className="table-actions">
          <button type="button" className="btn-row-action" onClick={() => setSelectedClassId(classroom.id)}>
            <Users aria-hidden="true" />{text("Xem lớp", "View classroom")}
          </button>
          <button type="button"
            className={classroom.lockedAt ? "btn-row-action" : "btn-row-action btn-row-action-danger"}
            disabled={isSubmitting} onClick={() => setConfirmation(classroom)}>
            {classroom.lockedAt
              ? <><LockOpen aria-hidden="true" />{text("Mở khóa", "Unlock")}</>
              : <><Lock aria-hidden="true" />{text("Khóa tạm", "Lock")}</>}
          </button>
        </div>
      ),
    },
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <AdminPageHeader title="Classroom Management" />
      <ApiFeedback state={classes} />
      {!classes.loading && !classes.error && (
        <div className="panel overflow-hidden">
          <RecordTable label={text("Lớp học")} columns={columns} rows={classes.data.items}
            emptyMessage={text("Chưa có lớp học.")} />
          <Pagination pagination={pagination} />
        </div>
      )}
      {confirmation && <AdminConfirmDialog
        title={confirmation.lockedAt ? text("Mở khóa kỹ thuật", "Unlock classroom") : text("Khóa tạm lớp học", "Temporarily lock classroom")}
        confirmLabel={confirmation.lockedAt ? text("Mở khóa", "Unlock") : text("Khóa tạm", "Lock")}
        busy={isSubmitting} onConfirm={changeLock} onClose={() => { if (!isSubmitting) setConfirmation(null); }}>
        <p className="font-semibold">{confirmation.name}</p>
        <p>{confirmation.lockedAt
          ? text("Mở khóa kỹ thuật giữ nguyên việc lưu trữ và bảng điểm của giảng viên.", "Unlocking does not change the instructor’s archive or final gradebook.")
          : text("Lớp tạm ngừng hoạt động trong khi xử lý sự cố. Thành viên, điểm và lịch sử được giữ nguyên.", "Pause access during an incident. Members, grades and history are preserved.")}</p>
      </AdminConfirmDialog>}
      {selected && <ClassroomDetailsPanel key={selected.id} classroom={selected}
        onClose={() => setSelectedClassId(null)} />}
    </div>
  );
}
