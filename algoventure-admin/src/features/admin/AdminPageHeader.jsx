import { useText } from "../../preferences/preferencesContext";
const pageTitles = {
  "User Management": "Quản lý tài khoản",
  "Classroom Management": "Quản lý lớp học",
  "Content & Levels": "Thư viện bài học",
  "System Analytics": "Phân tích hệ thống",
  "Feature Toggles": "Quản lý tính năng",
  Settings: "Cài đặt nền tảng",
};

export function AdminPageHeader({ title, children }) {
  const text = useText();
  return (
    <header className="admin-page-header">
      <div className="page-heading"><h1>{text(pageTitles[title] ?? title)}</h1></div>
      {children && <div className="page-header-actions">{children}</div>}
    </header>
  );
}
