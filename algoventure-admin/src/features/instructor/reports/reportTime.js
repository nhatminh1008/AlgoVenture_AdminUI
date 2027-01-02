import { useText } from "../../../preferences/preferencesContext";
import { vietnamTimeZone } from "../../../shared/timeZone.js";

// Both portal languages use day/month/year and the classroom's 24-hour clock.
const date = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: vietnamTimeZone,
});
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: vietnamTimeZone,
});

export function reportTime(value) {
  if (value == null || value === "") return "—";
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return "—";
  return `${date.format(instant)} ${clock.format(instant)}`;
}

export function reportDate(value) {
  if (value == null || value === "") return "—";
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? date.format(instant) : "—";
}

export function useReportDeadline() {
  const text = useText();
  return (record) => {
    if (!record?.dueAt) return "—";
    const cutoff = Date.parse(record.dueAt);
    if (!Number.isFinite(cutoff)) return "—";
    // Only date-only deadlines refer to the day preceding the exclusive midnight cutoff.
    if (record.preciseDeadline === false) return text("Hết ngày", "End of") + " " + reportDate(cutoff - 1);
    return reportTime(cutoff);
  };
}
