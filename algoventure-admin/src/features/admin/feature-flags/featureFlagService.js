import { api } from "../../../api/apiClient.js";

function visibleFlags(flags) {
  // A server still running the previous release can return the retired switch.
  return flags.filter((flag) => flag.id !== "adaptive");
}

export function listFeatureFlags() {
  return api("/admin/features").then(visibleFlags);
}

export function updateFeatureFlag(id, enabled) {
  return api(`/admin/features/${id}`, { method: "PUT", body: { enabled } }).then(visibleFlags);
}
