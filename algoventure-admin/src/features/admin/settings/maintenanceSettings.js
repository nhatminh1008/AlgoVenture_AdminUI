import { vietnamTimeZone } from "../../../shared/timeZone.js";

export function maintenanceLocalTime(instant) {
  if (!instant) return "";
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("sv-SE", {timeZone: vietnamTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(date).replace(" ", "T");
}

export function maintenanceEstimate(endLocal, now = Date.now()) {
  const errors = {};
  let end = null;
  if (endLocal) {
    const parsed = new Date(endLocal + ":00+07:00");
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(endLocal) || !Number.isFinite(parsed.getTime())
        || maintenanceLocalTime(parsed.toISOString()) !== endLocal) {
      errors.maintenanceEstimatedEndAt = "Thời điểm kết thúc dự kiến không hợp lệ.";
    } else if (parsed.getTime() <= now) errors.maintenanceEstimatedEndAt = "Giờ kết thúc dự kiến phải ở tương lai.";
    else end = parsed.toISOString();
  }
  return { end, errors };
}

export function maintenanceChange(enabled, reason, endLocal, now = Date.now()) {
  if (!enabled) return {payload: {maintenance: false}, errors: {}};
  const { end, errors } = maintenanceEstimate(endLocal, now);
  const clean = reason.trim();
  if (!clean) errors.maintenanceReason = "Vui lòng nhập lý do bảo trì.";
  else if (clean.length > 500) errors.maintenanceReason = "Lý do bảo trì không được vượt quá 500 ký tự.";
  return {payload: {maintenance: true, maintenanceReason: clean, maintenanceEstimatedEndAt: end}, errors};
}

export function scheduledNotice({ start, end, message }, now = Date.now()) {
  function parse(value) {
    const instant = Date.parse(value + ":00+07:00");
    if (!Number.isFinite(instant) || maintenanceLocalTime(instant) !== value)
      throw new Error("Lịch bảo trì không hợp lệ.");
    return instant;
  }
  const from = parse(start);
  const to = parse(end);
  if (from <= now || to <= from) throw new Error("Chọn giờ bắt đầu trong tương lai và giờ kết thúc muộn hơn.");
  if (!message?.trim() || message.trim().length > 500) throw new Error("Nhập nội dung từ 1 đến 500 ký tự.");
  return { startsAt: new Date(from).toISOString(), endsAt: new Date(to).toISOString(), message: message.trim() };
}

const unconfirmedSchedules = new Map();

// A response can be lost after the server commits. Keep an unacknowledged event per admin and
// normalized schedule, even across a reload. A confirmed new send should have its own event.
export function pendingSchedule(adminId, payload, storage) {
  const { startsAt, endsAt, message } = payload;
  const key = "algoventure.pending-maintenance:" + JSON.stringify([adminId, startsAt, endsAt, message]);
  let eventId = unconfirmedSchedules.get(key);
  try {
    storage ??= window.sessionStorage;
    eventId ??= storage.getItem(key);
  } catch { /* Storage is optional in private browsing. */ }
  eventId ??= globalThis.crypto?.randomUUID?.();
  // Legacy clients without UUID support use server-side deduplication by schedule and message.
  if (!eventId) return { payload, acknowledge() {} };
  unconfirmedSchedules.set(key, eventId);
  try { storage?.setItem(key, eventId); } catch { /* Keep the in-memory id for a retry. */ }
  return {
    payload: { ...payload, eventId },
    acknowledge() {
      if (unconfirmedSchedules.get(key) === eventId) unconfirmedSchedules.delete(key);
      try {
        if (storage?.getItem(key) === eventId) storage.removeItem(key);
      } catch { /* A storage failure cannot undo the confirmed send. */ }
    },
  };
}
