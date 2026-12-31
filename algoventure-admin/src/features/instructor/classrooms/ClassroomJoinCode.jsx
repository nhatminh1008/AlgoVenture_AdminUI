import { useCallback, useEffect, useState } from "react";
import { watchVisibleData } from "../../../shared/hooks/watchVisibleData";
import { useSecondsRemaining } from "../../../auth/authForms";
import { useText } from "../../../preferences/preferencesContext";
import { useApiData } from "../../../shared/hooks/useApiData";
import { getClassroomJoinCode, issueClassroomJoinCode } from "../workspace/instructorWorkspaceService";

function withDeadline(status) {
  const remaining = status.code ? Date.parse(status.expiresAt) - Date.parse(status.serverTime) : 0;
  return { ...status, deadline: remaining > 0 ? Date.now() + remaining : 0,
    initialSeconds: remaining > 0 ? Math.ceil(remaining / 1000) : 0 };
}

export default function ClassroomJoinCode({ classId }) {
  const text = useText();
  const load = useCallback(async () => withDeadline(await getClassroomJoinCode(classId)), [classId]);
  const state = useApiData(load, null);
  const [isIssuing, setIsIssuing] = useState(false);
  const [error, setError] = useState("");
  const { refresh, loading } = state;
  useEffect(() => watchVisibleData(refresh, { poll: true, paused: loading || isIssuing }), [refresh, loading, isIssuing]);
  const secondsRemaining = useSecondsRemaining(state.data?.deadline ?? 0);
  const seconds = Math.min(secondsRemaining, state.data?.initialSeconds ?? 0);
  const code = seconds > 0 ? state.data?.code : null;
  const expired = state.data?.expired || (state.data?.code && seconds === 0);
  const clock = [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, "0")).join(":");

  async function issue() {
    if (state.loading || isIssuing || code) return;
    setIsIssuing(true);
    setError("");
    try {
      state.setData(withDeadline(await issueClassroomJoinCode(classId)));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setIsIssuing(false);
    }
  }

  if (state.loading && !state.data) return <span role="status">{text("Đang tải…", "Loading…")}</span>;

  return (
    <div className="instructor-invite flex-wrap">
      {state.error ? (
        <>
          <span role="alert">{text(state.error)}</span>
          <button type="button" className="btn-secondary" onClick={state.refresh}>{text("Thử lại", "Try again")}</button>
        </>
      ) : code ? (
        <>
          <span>{text("Mã tham gia", "Join code")}</span>
          <strong>{code}</strong>
          <span role="timer" className="tabular-nums" aria-label={text("Thời gian còn lại", "Time remaining")}>{clock}</span>
        </>
      ) : (
        <>
          {expired && <span role="status">{text("Mã đã hết hạn", "Code expired")}</span>}
          <button type="button" className="btn-secondary" onClick={issue} disabled={isIssuing || state.loading}>
            {isIssuing ? text("Đang cấp mã…", "Issuing code…") :
              expired ? text("Cấp mã mới", "Issue new code") : text("Cấp mã tham gia", "Issue join code")}
          </button>
        </>
      )}
      {error && <span role="alert" className="text-portal-danger-ink">{text(error)}</span>}
    </div>
  );
}
