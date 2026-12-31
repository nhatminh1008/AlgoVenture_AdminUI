import { useLocale, useText } from "../../../preferences/preferencesContext";
import { vietnamTimeZone } from "../../../shared/timeZone.js";

const options = { dateStyle: "short", timeStyle: "short", timeZone: vietnamTimeZone };
const formats = {
  "vi-VN": new Intl.DateTimeFormat("vi-VN", options),
  "en-US": new Intl.DateTimeFormat("en-US", options),
};
const dateOptions = { year: "numeric", month: "2-digit", day: "2-digit", timeZone: vietnamTimeZone };
const dates = {
  "vi-VN": new Intl.DateTimeFormat("vi-VN", dateOptions),
  "en-US": new Intl.DateTimeFormat("en-US", dateOptions),
};
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: vietnamTimeZone,
});

export function useReportTime() {
  const format = formats[useLocale()];
  return (value) => value ? format.format(new Date(value)) : "—";
}

export function useReportDate() {
  const format = dates[useLocale()];
  return (value) => format.format(new Date(value));
}

export function useReportDeadline() {
  const text = useText();
  const date = useReportDate();
  return (record) => {
    if (!record?.dueAt) return "—";
    const cutoff = Date.parse(record.dueAt);
    // Only date-only deadlines refer to the day preceding the exclusive midnight cutoff.
    if (record.preciseDeadline === false) return text("Hết ngày", "End of") + " " + date(cutoff - 1);
    return date(cutoff) + " · " + clock.format(cutoff);
  };
}
