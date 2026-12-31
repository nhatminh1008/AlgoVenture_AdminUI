import InstructorNotices from "../features/instructor/workspace/InstructorNotices";
import { useText } from "../preferences/preferencesContext";
import { useAuth } from "../auth/useAuth";
import { Outlet, useLocation } from "react-router-dom";
import {
  GraduationCap,
  ClipboardList,
  ListChecks,
  TrendingUp,
  Download,
} from "lucide-react";
import { instructorActivePath } from "../features/instructor/workspace/useInstructorNavigation";
import { useInstructorScroll } from "../features/instructor/workspace/useInstructorScroll";
import PortalFrame from "./PortalFrame";
import "./InstructorLayout.css";

const InstructorLayout = () => {
  const text = useText();
  const { user, logout } = useAuth();
  const { pathname, search } = useLocation();
  const activePath = instructorActivePath(pathname, search);
  useInstructorScroll();
  const navItems = [
    {
      path: "/instructor/classes",
      name: text("Lớp của tôi"), group: text("Giảng dạy"),
      icon: <GraduationCap size={20} />,
    },
    {
      path: "/instructor/challenges",
      name: text("Bộ thử thách"), group: text("Giảng dạy"),
      icon: <ClipboardList size={20} />,
    },
    {
      path: "/instructor/quizzes",
      name: text("Trắc nghiệm"), group: text("Giảng dạy"),
      icon: <ListChecks size={20} />,
    },
    {
      path: "/instructor/progress",
      name: text("Tiến độ học tập"), group: text("Theo dõi & báo cáo"),
      icon: <TrendingUp size={20} />,
    },
    {
      path: "/instructor/export",
      name: text("Xuất kết quả"), group: text("Theo dõi & báo cáo"),
      icon: <Download size={20} />,
    },
  ];

  return (
    <PortalFrame user={user} logout={logout} navItems={navItems} activePath={activePath}
      pageTitle={activePath ? undefined : text("Trang không tồn tại", "Page not found")} className="instructor-shell">
      <InstructorNotices />
      <Outlet />
    </PortalFrame>
  );
};

export default InstructorLayout;
