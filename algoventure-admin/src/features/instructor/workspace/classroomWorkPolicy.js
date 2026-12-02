export function workSettings(values) {
  return { dueTime: values.due ? values.dueTime?.trim() || null : null };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export const classroomDeadlineMessages = {
  required: "Hãy chọn ngày hết hạn.",
  invalidDate: "Hãy nhập ngày hết hạn hợp lệ.",
  invalidTime: "Hãy nhập giờ hết hạn hợp lệ.",
  dateBeforeTime: "Hãy chọn ngày trước khi đặt giờ hết hạn.",
  pastDate: "Ngày hết hạn đã qua. Hãy chọn hôm nay hoặc một ngày sau đó.",
  pastTime: "Giờ hết hạn phải sau thời điểm hiện tại (UTC+7).",
};

export function classroomDeadlineStatus(values, now = Date.now(), { required = true } = {}) {
  const { due } = values;
  if (!due) {
    if (values.dueTime?.trim()) return { field: "due", reason: "dateBeforeTime" };
    return required ? { field: "due", reason: "required" } : {};
  }

  const date = due.replace(/^\d{5,6}(?=-)/, (year) => `+${year.padStart(6, "0")}`);
  const dayEnd = Date.parse(`${date}T00:00:00+07:00`) + DAY_MS;
  if (!Number.isFinite(dayEnd)) return { field: "due", reason: "invalidDate" };
  if (now >= dayEnd) return { field: "due", reason: "pastDate" };

  const { dueTime } = workSettings(values);
  const cutoff = dueTime ? Date.parse(`${date}T${dueTime}+07:00`) : dayEnd;
  if (!Number.isFinite(cutoff)) return { field: "dueTime", reason: "invalidTime", recheckAt: dayEnd };
  if (now >= cutoff) return { field: "dueTime", reason: "pastTime", recheckAt: dayEnd };
  return { recheckAt: cutoff };
}

export function dueLabel(record) {
  if (!record.due) return "";
  return [record.due, record.dueTime?.slice(0, 5)].filter(Boolean).join(" ");
}
