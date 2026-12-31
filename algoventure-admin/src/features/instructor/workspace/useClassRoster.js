import { useCallback, useEffect, useRef } from "react";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { watchVisibleData } from "../../../shared/hooks/watchVisibleData";
import { loadRoster, rosterChanged } from "./assessmentService";
import { useClassrooms } from "./useClassrooms";

// A tab transition starts a fresh request. The current roster, departures and class flags
// must all come from that request, even if the instructor's workspace was opened earlier.
export function useClassRoster(classId, view, paused = false) {
  const { classData, refresh: refreshWorkspace } = useClassrooms();
  const initial = classData(classId);
  const request = useApiDataWithErrorToast(useCallback(
    function classroomRoster() { return classId && view ? loadRoster(classId) : null; }, [classId, view]), null);
  const { data, refresh } = request;
  const current = data?.classId === classId && data?.students ? data : null;
  const compared = useRef(null);
  useEffect(() => {
    if (!current || compared.current === current) return;
    compared.current = current;
    if (rosterChanged(initial, current)) refreshWorkspace();
  }, [current, initial, refreshWorkspace]);

  const suspended = !classId || !view || paused || request.loading;
  useEffect(() => watchVisibleData(refresh, { poll: true, paused: suspended }), [refresh, suspended]);

  const classroom = current && initial.classroom ? {
    ...initial.classroom,
    archivedAt: current.archivedAt ?? null,
    lockedAt: current.lockedAt ?? null,
    exportedAt: current.exportedAt ?? null,
  } : initial.classroom;
  return {
    ...initial,
    classroom,
    students: current?.students ?? initial.students,
    departures: current?.departures ?? [],
    loading: request.loading && !current,
    error: request.error,
    refresh,
    reload: () => Promise.all([refresh(), refreshWorkspace()]),
  };
}
