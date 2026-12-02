import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useState } from "react";
import { Lock, LockOpen, Users } from "lucide-react";
import { listClassrooms, setClassroomLocked } from "./adminClassroomService";
import AdminConfirmDialog from "../AdminConfirmDialog";
import ClassroomDetailsPanel from "./ClassroomDetailsPanel";
import { listUsers } from "../users/userService";
import { AdminPageHeader } from "../AdminPageHeader";
import RecordTable from "../../../shared/components/RecordTable";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { getLevel } from "../../../shared/curriculum/curriculumCatalog";

export default function AdminClassroomsPage() {
  const text = useText();
  const toast = useActionToast();
  const classes = useApiDataWithErrorToast(listClassrooms, []);
  const users = useApiDataWithErrorToast(listUsers, []);
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const usersById = new Map(users.data.map((user) => [user.id, user]));
  const selected = classes.data.find(({ id }) => id === selectedClassId);

  async function changeLock() {
    if (isSubmitting || !confirmation) return;
    const classroom = confirmation;
    const locked = !classroom.archivedAt;
    setIsSubmitting(true);
    try {
      const updated = await setClassroomLocked(classroom.id, locked);
      setConfirmation(null);
      classes.setData((rows) => rows.map((row) => row.id === updated.id ? updated : row));
      toast(locked ? text("Đã lưu trữ lớp học.", "Classroom archived.") : text("Đã khôi phục lớp học.", "Classroom restored."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setIsSubmitting(false);
    }
  }

  const pagination = usePagination(classes.data, undefined);
  const columns = [
    {
      key: "name", title: text("Lớp học"), layout: "primary",
      render: (classroom) => <>
        {classroom.name}
        {classroom.archivedAt && <small className="block text-slate-500">{text("Đã lưu trữ", "Archived")}</small>}
      </>,
    },
    { key: "level", title: text("Cấp độ"), render: (classroom) => text(getLevel(classroom.level)?.label ?? classroom.level) },
    {
      key: "instructor", title: text("Giảng viên"),
      render: (classroom) => usersById.get(classroom.instructorId)?.name ?? text("Giảng viên chưa xác định", "Unknown instructor"),
    },
    {
      key: "actions", title: text("Thao tác"), layout: "actions",
      render: (classroom) => (
        <div className="table-actions">
          <button type="button" className="btn-row-action" onClick={() => setSelectedClassId(classroom.id)}>
            <Users aria-hidden="true" />{text("Xem lớp", "View classroom")}
          </button>
          <button type="button"
            className={classroom.archivedAt ? "btn-row-action" : "btn-row-action btn-row-action-danger"}
            disabled={isSubmitting} onClick={() => setConfirmation(classroom)}>
            {classroom.archivedAt
              ? <><LockOpen aria-hidden="true" />{text("Khôi phục", "Restore")}</>
              : <><Lock aria-hidden="true" />{text("Lưu trữ", "Archive")}</>}
          </button>
        </div>
      ),
    },
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <AdminPageHeader title="Classroom Management" />
      <ApiFeedback state={classes} />
      <ApiFeedback state={users} />
      {!classes.loading && !classes.error && (
        <div className="panel overflow-hidden">
          <RecordTable label={text("Lớp học")} columns={columns} rows={pagination.items}
            emptyMessage={text("Chưa có lớp học.")} />
          <Pagination pagination={pagination} />
        </div>
      )}
      {confirmation && <AdminConfirmDialog
        title={confirmation.archivedAt ? text("Khôi phục lớp học", "Restore classroom") : text("Lưu trữ lớp học", "Archive classroom")}
        confirmLabel={confirmation.archivedAt ? text("Khôi phục", "Restore") : text("Lưu trữ", "Archive")}
        busy={isSubmitting} onConfirm={changeLock} onClose={() => { if (!isSubmitting) setConfirmation(null); }}>
        <p className="font-semibold">{confirmation.name}</p>
        <p>{confirmation.archivedAt
          ? text("Lớp sẽ hoạt động trở lại. Thành viên và lịch sử cũ được giữ nguyên; các hạn nộp và trạng thái bài giao vẫn áp dụng.",
            "The classroom will become active again. Members and history are retained; assignment statuses and deadlines still apply.")
          : text("Lớp chuyển sang chỉ xem: không thể tham gia, bắt đầu hoặc nộp bài mới. Thành viên, điểm và lịch sử vẫn được giữ nguyên.",
            "The classroom becomes read-only: joining, starting or submitting new work is blocked. Members, scores and history are retained.")}</p>
      </AdminConfirmDialog>}
      {selected && <ClassroomDetailsPanel key={selected.id} classroom={selected}
        onClose={() => setSelectedClassId(null)} />}
    </div>
  );
}
