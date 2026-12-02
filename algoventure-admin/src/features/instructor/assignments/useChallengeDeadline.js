import { useEffect, useState } from "react";
import { challengeDeadlineMessages, challengeDeadlineStatus } from "../workspace/classroomWorkPolicy";

const MAX_TIMEOUT_MS = 2_147_483_647;

export function useChallengeDeadline(values, active) {
  const { due, dueTime } = values;
  const [now, setNow] = useState(Date.now);
  const [inputErrors, setInputErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const status = challengeDeadlineStatus(values, now);

  useEffect(() => {
    if (!active) return;
    let timeout;
    function check() {
      clearTimeout(timeout);
      const current = Date.now();
      setNow(current);
      const { recheckAt } = challengeDeadlineStatus({ due, dueTime }, current);
      if (recheckAt) timeout = setTimeout(check, Math.min(recheckAt - current, MAX_TIMEOUT_MS));
    }
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [active, due, dueTime]);

  function deadlineError(result, showRequired) {
    if (inputErrors.due) return { field: "due", message: challengeDeadlineMessages.invalidDate };
    if (result.field === "due" && (result.reason !== "required" || showRequired)) {
      return { field: "due", message: challengeDeadlineMessages[result.reason] };
    }
    if (inputErrors.dueTime) return { field: "dueTime", message: challengeDeadlineMessages.invalidTime };
    if (result.field === "dueTime") {
      return { field: "dueTime", message: challengeDeadlineMessages[result.reason] };
    }
    return serverError;
  }

  const error = deadlineError(status, Object.hasOwn(inputErrors, "due"));

  return {
    error,
    canSubmit: !status.field && !error,
    onInput(field, input) {
      const { value, validity: { badInput } } = input;
      setNow(Date.now());
      setServerError(null);
      setInputErrors((previous) => field === "due" && !value
        ? { due: badInput }
        : { ...previous, [field]: badInput });
    },
    validate() {
      const current = Date.now();
      const result = challengeDeadlineStatus(values, current);
      setNow(current);
      return !deadlineError(result, true);
    },
    showServerError(fields) {
      const field = fields?.due ? "due" : "dueTime";
      const message = fields?.[field];
      if (!message) return false;
      setServerError({ field, message });
      return true;
    },
  };
}
