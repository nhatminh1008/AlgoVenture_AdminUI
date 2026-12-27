export const difficultyLabels = { Easy: "Dễ", Medium: "Vừa", Hard: "Khó" };
export const roleLabels = { admin: "Quản trị viên", instructor: "Giảng viên", learner: "Học viên" };
export const statusLabels = { Active: "Hoạt động", Publish: "Đã công bố", Unpublished: "Chưa công bố", Draft: "Bản nháp", Suspended: "Tạm khóa", Inactive: "Không hoạt động", Deactive: "Đã vô hiệu hóa", Closed: "Đã đóng" };
export const actionLabels = {
  "user.reactivate": ["Kích hoạt lại tài khoản", "Reactivate account"],
  "maintenance.enable": ["Bật bảo trì hệ thống", "Enable maintenance"],
  "maintenance.disable": ["Tắt bảo trì hệ thống", "Disable maintenance"],
  "maintenance.update": ["Cập nhật thông tin bảo trì", "Update maintenance details"],
  "assignment.save": ["Lưu bộ thử thách", "Save challenge set"],
  "classroom.save": ["Lưu lớp học", "Save classroom"],
  "learner.register": ["Đăng ký tài khoản học viên", "Register learner account"],
  "quiz.save": ["Lưu bài trắc nghiệm", "Save quiz"],
  "quiz.delete": ["Xóa bài trắc nghiệm", "Delete quiz"],
  "user.create": ["Tạo tài khoản", "Create account"],
  "user.update": ["Cập nhật tài khoản", "Update account"],
  "user.lock": ["Khóa tài khoản", "Lock account"],
  "user.deactivate": ["Vô hiệu hóa tài khoản", "Deactivate account"],
  "admin.profile.update": ["Cập nhật hồ sơ quản trị viên", "Update administrator profile"],
  "learner.profile.update": ["Cập nhật hồ sơ học viên", "Update learner profile"],
  "instructor.profile.update": ["Cập nhật hồ sơ giảng viên", "Update instructor profile"],
  "auth.password_reset": ["Đặt lại mật khẩu", "Reset password"],
  "classroom.assign-instructor": ["Phân công giảng viên", "Assign instructor"],
  "classroom.lock": ["Quản trị viên lưu trữ lớp học", "Administrator archived a classroom"],
  "classroom.unlock": ["Khôi phục lớp học", "Restore classroom"],
  "classroom.archive": ["Giảng viên lưu trữ lớp học", "Instructor archived a classroom"],
  "assignment.close": ["Đóng bộ thử thách", "Close challenge set"],
  "assignment.archive": ["Lưu trữ bộ thử thách", "Archive challenge set"],
  "quiz.close": ["Đóng bài trắc nghiệm", "Close quiz"],
  "quiz.archive": ["Lưu trữ bài trắc nghiệm", "Archive quiz"],
  "algorithm.configure": ["Cấu hình bài học", "Configure lesson"],
  "feature.configure": ["Cấu hình tính năng", "Configure feature"],
  "settings.save": ["Lưu cài đặt", "Save settings"],
  "material.upload": ["Tải lên tài liệu", "Upload material"],
  "material.delete": ["Xóa tài liệu", "Delete material"],
  "enrollment.create": ["Thêm học viên vào lớp", "Enroll learner"],
  "enrollment.remove": ["Gỡ học viên khỏi lớp", "Remove learner"],
  "assignment.deliver": ["Giao bộ thử thách", "Deliver challenge set"],
  "assignment.template.archive": ["Lưu trữ mẫu thử thách", "Archive challenge template"],
  "auth.email_change": ["Đổi email", "Change email"],
  "achievement.configure": ["Cấu hình thành tựu", "Configure achievement"],
  "auth.password_change": ["Đổi mật khẩu", "Change password"],
  "user.unlock": ["Mở khóa tài khoản", "Unlock account"],
  "user.role_change": ["Đổi vai trò", "Change role"],
  "quiz.deliver": ["Giao bài trắc nghiệm", "Deliver quiz"],
  "quiz.add_recipients": ["Thêm người nhận bài trắc nghiệm", "Add quiz recipients"],
  "quiz_template.save": ["Lưu mẫu trắc nghiệm", "Save quiz template"],
  "quiz_template.copy": ["Sao chép mẫu trắc nghiệm", "Copy quiz template"],
  "quiz_template.archive": ["Lưu trữ mẫu trắc nghiệm", "Archive quiz template"],
  "account.google.link": ["Liên kết tài khoản Google", "Link Google account"],
  "learner.google.register": ["Đăng ký học viên bằng Google", "Register learner with Google"],
};

export function actionLabel(action, text = (vi) => vi) {
  const label = Object.hasOwn(actionLabels, action) ? actionLabels[action] : null;
  if (label) return text(...label);
  const readable = String(action ?? "").replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim();
  const detail = readable ? readable[0].toUpperCase() + readable.slice(1) : text("Chưa xác định", "Unknown");
  return `${text("Thao tác", "Action")}: ${detail}`;
}
