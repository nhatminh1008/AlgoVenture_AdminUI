import { api } from "../../../api/apiClient.js";
import { actionLabels } from "../recordLabels.js";

export function getAdminAnalytics() {
  return api("/admin/analytics");
}

export function getInteractionLog(page) {
  return api("/admin/interaction-logs?page=" + page + "&size=10");
}

function fold(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "").replaceAll("đ", "d");
}

export function getAdminAuditLog(page, { query, kind, fromDate, toDate }, size = 10) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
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
  return api(`/admin/audit-logs?${params}`);
}

export async function exportAuditLog(filters) {
  const events = new Map();
  for (let page = 0; ; page++) {
    const batch = await getAdminAuditLog(page, filters, 50);
    const previous = events.size;
    for (const event of batch.events) events.set(event.id, event);
    if (!batch.hasNext) break;
    if (events.size === previous) throw new Error("Không tải được trang nhật ký tiếp theo.");
  }
  return { filters, events: [...events.values()] };
}
