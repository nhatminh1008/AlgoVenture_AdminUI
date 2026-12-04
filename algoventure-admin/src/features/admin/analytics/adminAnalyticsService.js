import { api } from "../../../api/apiClient.js";
import { actionLabels } from "../recordLabels.js";

export const interactionEventLabels = {
  started: ["Bắt đầu", "Started"],
  stage: ["Bắt đầu chặng", "Stage started"],
  stage_completed: ["Hoàn thành chặng", "Stage completed"],
  move: ["Di chuyển", "Move"],
  action: ["Thao tác", "Action"],
  pause: ["Tạm dừng", "Paused"],
  resume: ["Tiếp tục", "Resumed"],
  completed: ["Hoàn thành", "Completed"],
  abandoned: ["Rời lượt chơi", "Abandoned"],
  timed_out: ["Hết giờ", "Timed out"],
};

export function getAdminAnalytics() {
  return api("/admin/analytics");
}

function fold(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "").replaceAll("đ", "d");
}

export function getAdminLog(view, page, { query, kind, fromDate, toDate }) {
  const interaction = view === "interaction";
  const params = new URLSearchParams({ page: String(page) });
  if (fromDate) params.set("fromDate", fromDate);
  if (toDate) params.set("toDate", toDate);
  if (kind) params.set("kind", kind);
  if (query) {
    params.set("q", query);
    const term = fold(query);
    const labels = interaction ? interactionEventLabels : actionLabels;
    if (term) {
      for (const [code, names] of Object.entries(labels)) {
        if (names.some((name) => fold(name).includes(term))) params.append("matchingKinds", code);
      }
    }
  }
  return api(`/admin/${interaction ? "interaction-logs" : "audit-logs"}?${params}`);
}
