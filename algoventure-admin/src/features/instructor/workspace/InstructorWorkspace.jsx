import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { useText } from "../../../preferences/preferencesContext";
import { ClassroomProvider } from "./ClassroomContext";

export default function InstructorWorkspace() {
  const text = useText();
  return <ClassroomProvider>
    <Suspense fallback={<p role="status" className="p-8">{text("Đang tải giao diện…")}</p>}>
      <Outlet />
    </Suspense>
  </ClassroomProvider>;
}
