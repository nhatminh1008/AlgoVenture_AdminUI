import { Outlet } from "react-router-dom";
import { useText } from "../../../preferences/preferencesContext";
import { ClassroomProvider } from "./ClassroomContext";
import { useClassrooms } from "./useClassrooms";

export default function InstructorWorkspace() {
  return <ClassroomProvider><InstructorContent /></ClassroomProvider>;
}

function InstructorContent() {
  const text = useText();
  const { stateLoadError, refresh } = useClassrooms();

  return <>
    {stateLoadError && (
      <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <span>{text(stateLoadError)}</span>
        <button className="btn-secondary" type="button" onClick={refresh}>{text("Thử lại")}</button>
      </div>
    )}
    <Outlet />
  </>;
}
