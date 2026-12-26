import { api } from "../../../api/apiClient.js";
import { actionLabels } from "../recordLabels.js";

export function getAdminAnalytics(signal) {
  return api("/admin/analytics", { signal });
}

function fold(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "").replaceAll("đ", "d");
}

export function getAdminAuditLog(page, { query, kind, fromDate, toDate }, signal) {
  const params = new URLSearchParams({ page: String(page), size: "10" });
  if (fromDate) params.set("fromDate", fromDate);
  if (toDate) params.set("toDate", toDate);
  if (kind) params.set("kind", kind);
  if (query) {
    params.set("q", query);
    const term = fold(query);
    if (term) {
      for (const [code, names] of Object.entries(actionLabels)) {
        if (names.some((name) => fold(name).includes(term))) params.append("matchingKinds", code);
      }
    }
  }
  return api(`/admin/audit-logs?${params}`, { signal });
}
