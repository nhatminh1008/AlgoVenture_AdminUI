import { api } from "../../../api/apiClient.js";

export async function listUsers(page = 0, query = "", role = "all") {
  const size = 10;
  const params = new URLSearchParams({ page, size });
  if (query.trim()) params.set("q", query.trim());
  if (role !== "all") params.set("role", role);
  const result = await api(`/admin/users?${params}`);
  if (!Array.isArray(result)) return result;
  // Older servers ignore paging parameters and return the entire list.
  const search = query.trim().toLowerCase();
  const matching = result.filter(account => (role === "all" || account.role === role)
    && [account.name, account.email, account.username].join(" ").toLowerCase().includes(search));
  const total = matching.length;
  return { items: matching.slice(page * size, (page + 1) * size), page, size, total, totalPages: Math.ceil(total / size) };
}

function profileFields({ dateOfBirth, phone, address }) {
  return {
    dateOfBirth: dateOfBirth || null,
    phone: phone?.trim() || null,
    address: address?.trim() || null,
  };
}

export function createUser(user) {
  return api("/admin/users", {
    method: "POST",
    body: {
      email: user.email.trim(),
      username: user.username?.trim() || undefined,
      name: user.name.trim(),
      password: user.password,
      role: user.role,
      ...(user.role === "admin" && { status: user.status }),
      profile: profileFields(user),
    },
  });
}

export async function setUserLocked(user, locked) {
  const path = "/admin/users/" + encodeURIComponent(user.id);
  try {
    await api("/admin/users/access-actions");
  } catch (error) {
    // Older backends reject the capability path during Spring Security's error dispatch.
    if (![403, 404, 405].includes(error.status)) throw error;
    return api(path, {
      method: "PUT",
      body: { name: user.name, role: user.role, status: locked ? "Suspended" : "Active" },
    });
  }
  if (locked) return lockUser(user.id);
  return api(path + "/unlock", { method: "PUT" });
}

export function lockUser(id) {
  return api("/admin/users/" + encodeURIComponent(id) + "/lock", { method: "PUT" });
}

export function deactivateUser(id) {
  return api("/admin/users/" + encodeURIComponent(id) + "/deactivate", { method: "PUT" });
}

export function reactivateUser(id) {
  return api("/admin/users/" + encodeURIComponent(id) + "/reactivate", { method: "PUT" });
}

export function roleDependencies(id) {
  return api("/admin/users/" + encodeURIComponent(id) + "/role-dependencies");
}

export function changeUserRole({ id, role }) {
  return api("/admin/users/" + encodeURIComponent(id) + "/role", {
    method: "PUT",
    body: { role },
  });
}
