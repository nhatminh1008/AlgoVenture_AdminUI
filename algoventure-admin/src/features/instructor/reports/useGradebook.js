import { useCallback, useEffect } from "react";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { loadGradebook } from "../workspace/assessmentService";
import { watchVisibleData } from "../../../shared/hooks/watchVisibleData";
import { useClassrooms } from "../workspace/useClassrooms";

export function useGradebook(classId, { live = false, paused = false, enabled = true } = {}) {
  const { refresh } = useClassrooms();
  const request = useApiDataWithErrorToast(useCallback(() => enabled ? loadGradebook(classId) : null, [classId, enabled]), null);
  const { refresh: refreshGrades } = request;
  // Membership may change even when no work is open.
  const poll = live && Boolean(request.data);
  const suspend = !enabled || paused || request.loading;
  useEffect(() => watchVisibleData(refreshGrades, { poll, paused: suspend }), [refreshGrades, poll, suspend]);
  return { ...request, reload: () => Promise.all([refreshGrades(), refresh()]) };
}
