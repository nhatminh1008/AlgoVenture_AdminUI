import { maintenanceEstimate, maintenanceLocalTime } from "../settings/maintenanceSettings.js";

export function lessonMaintenanceDraft(lesson) {
  return {
    estimatedEnd: maintenanceLocalTime(lesson.maintenanceEstimatedEndAt),
    replace: false,
    nextVersion: (lesson.sceneVersion ?? 1) + 1,
    compatible: true,
  };
}

export function lessonMaintenanceChange(lesson, status, draft, now = Date.now()) {
  const current = lesson.sceneVersion ?? 1;
  const { end, errors } = maintenanceEstimate(status === "Unpublished" ? draft.estimatedEnd : "", now);
  const nextVersion = draft.replace ? Number(draft.nextVersion) : current;
  if (draft.replace && lesson.status !== "Unpublished") {
    errors.sceneVersion = "Hãy bật bảo trì trước khi thay màn chơi.";
  } else if (draft.replace && (!Number.isInteger(nextVersion) || nextVersion <= current || nextVersion > 2147483647)) {
    errors.sceneVersion = "Phiên bản mới phải là số nguyên lớn hơn phiên bản hiện tại.";
  }
  const payload = {
    maintenanceEstimatedEndAt: end,
    sceneVersion: nextVersion,
    compatibleWithPrevious: !draft.replace || draft.compatible,
  };
  return { payload, errors };
}
