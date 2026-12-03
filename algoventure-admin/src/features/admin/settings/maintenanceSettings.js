import { vietnamTimeZone } from "../../../shared/timeZone.js";

export function maintenanceLocalTime(instant) {
  if (!instant) return "";
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("sv-SE", {timeZone: vietnamTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(date).replace(" ", "T");
}

export function maintenanceChange(enabled, reason, endLocal, now = Date.now()) {
  if (!enabled) return {payload: {maintenance: false}, errors: {}};
  const errors = {};
  const clean = reason.trim();
  if (!clean) errors.maintenanceReason = "Vui lòng nhập lý do bảo trì.";
  else if (clean.length > 500) errors.maintenanceReason = "Lý do bảo trì không được vượt quá 500 ký tự.";
  let end = null;
  if (endLocal) {
    const parsed = new Date(endLocal + ":00+07:00");
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(endLocal) || !Number.isFinite(parsed.getTime())
        || maintenanceLocalTime(parsed.toISOString()) !== endLocal) {
      errors.maintenanceEstimatedEndAt = "Thời điểm kết thúc dự kiến không hợp lệ.";
    } else if (parsed.getTime() <= now) errors.maintenanceEstimatedEndAt = "Giờ kết thúc dự kiến phải ở tương lai.";
    else end = parsed.toISOString();
  }
  return {payload: {maintenance: true, maintenanceReason: clean, maintenanceEstimatedEndAt: end}, errors};
}
