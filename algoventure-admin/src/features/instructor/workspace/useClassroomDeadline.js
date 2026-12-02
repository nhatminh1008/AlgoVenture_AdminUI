import { useEffect, useState } from "react";
import { classroomDeadlineMessages, classroomDeadlineStatus } from "./classroomWorkPolicy";

const MAX_TIMEOUT_MS = 2_147_483_647;

export function useClassroomDeadline(values, active, { required = true } = {}) {
  const { due, dueTime } = values;
  const [now, setNow] = useState(Date.now);
  const [inputErrors, setInputErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const status = classroomDeadlineStatus(values, now, { required });

  useEffect(() => {
    if (!active) return;
    let timeout;
    function check() {
      clearTimeout(timeout);
      const current = Date.now();
      setNow(current);
      const { recheckAt } = classroomDeadlineStatus({ due, dueTime }, current, { required });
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
  }, [active, due, dueTime, required]);

  function deadlineError(result, showRequired) {
    if (inputErrors.due) return { field: "due", message: classroomDeadlineMessages.invalidDate };
    if (result.field === "due" && (result.reason !== "required" || showRequired)) {
      return { field: "due", message: classroomDeadlineMessages[result.reason] };
    }
    if (inputErrors.dueTime) return { field: "dueTime", message: classroomDeadlineMessages.invalidTime };
    if (result.field === "dueTime") {
      return { field: "dueTime", message: classroomDeadlineMessages[result.reason] };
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
      const result = classroomDeadlineStatus(values, current, { required });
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
