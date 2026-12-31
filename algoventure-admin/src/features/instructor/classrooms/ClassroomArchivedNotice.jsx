import { useText } from "../../../preferences/preferencesContext";

export default function ClassroomArchivedNotice() {
  const text = useText();
  return <div role="status" className="panel mb-5 space-y-2 p-4">
    <h2 className="font-semibold">{text("Lớp học đã được lưu trữ", "Classroom archived")}</h2>
    <p>{text(
      "Bạn vẫn có thể tra cứu lớp và quản lý quyền xem đáp án của quiz đã đóng trong mục Quản lý bài và điểm. Không thể sửa lớp, thêm thành viên, giao hoặc nộp bài mới khi lớp đang lưu trữ.",
      "You can still review class records and manage closed quiz answers under Manage work and grades. Editing the class, adding members, assigning or submitting new work is blocked while archived.",
    )}</p>
    <p>{text(
      "Khi giảng viên khôi phục lớp, kết quả vẫn được giữ. Mã cũ hết hiệu lực và bài đã kết thúc không mở lại.",
      "When the instructor restores the class, saved results remain unchanged. Old join codes stay invalid and completed work stays closed.",
    )}</p>
  </div>;
}
