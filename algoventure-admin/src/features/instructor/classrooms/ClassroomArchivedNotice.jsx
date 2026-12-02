import { useText } from "../../../preferences/preferencesContext";

export default function ClassroomArchivedNotice() {
  const text = useText();
  return <div role="status" className="panel mb-5 space-y-2 p-4">
    <h2 className="font-semibold">{text("Lớp học đã được lưu trữ — chỉ xem", "Classroom archived — read-only")}</h2>
    <p>{text(
      "Bạn vẫn có thể xem thành viên, bài đã giao và kết quả cũ. Không thể sửa lớp, thêm thành viên, giao hoặc nộp bài mới khi lớp đang lưu trữ.",
      "You can still view members, assigned work and past results. Editing the classroom, adding members, assigning or submitting new work is blocked while it is archived.",
    )}</p>
    <p>{text(
      "Liên hệ quản trị viên để khôi phục lớp. Dữ liệu và tiến độ đã lưu vẫn được giữ nguyên; hạn nộp và trạng thái bài giao vẫn áp dụng sau khi khôi phục.",
      "Contact an administrator to restore the classroom. Saved data and progress are retained; assignment deadlines and statuses still apply after restoration.",
    )}</p>
  </div>;
}
