let csrfRequest;
let sessionVersion = 0;
let expiredSessionVersion;
let currentAccountKey = null;
const pendingReads = new Map();

export function accountSessionKey(account) {
  return account ? `${account.role}:${account.id}` : null;
}

function resetSession(accountKey = null) {
  sessionVersion++;
  pendingReads.clear();
  currentAccountKey = accountKey;
  csrfRequest = undefined;
}

export function invalidatePortalSession() {
  expiredSessionVersion = undefined;
  resetSession();
}

// Share only concurrent reads. Never retain a completed response or join a
// request from a previous session or one started before a successful write.
export function sharedRead(path) {
  if (pendingReads.has(path)) return pendingReads.get(path);
  const pending = api(path).finally(() => {
    if (pendingReads.get(path) === pending) pendingReads.delete(path);
  });
  pendingReads.set(path, pending);
  return pending;
}

function getCsrfToken() {
  if (!csrfRequest) {
    const request = fetch("/api/auth/csrf", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const { token, headerName } = (await response.json()) ?? {};
        if (typeof token !== "string" || !token.trim() ||
            typeof headerName !== "string" || !headerName.trim()) throw new Error();
        return { token, headerName };
      })
      .catch(() => {
        if (csrfRequest === request) csrfRequest = undefined;
        throw new Error("Không kết nối được dịch vụ xác thực.");
      });
    csrfRequest = request;
  }
  return csrfRequest;
}

export async function api(path, options = {}) {
  const method = options.method || "GET";
  const isWrite = method !== "GET" && method !== "HEAD";
  const version = sessionVersion;
  const tokenRequest = isWrite ? getCsrfToken() : csrfRequest;
  const headers = { ...options.headers };
  const isForm = options.body instanceof FormData;
  if (options.body && !isForm) headers["Content-Type"] = "application/json";
  if (isWrite) {
    const csrf = await tokenRequest;
    if (version !== sessionVersion) throw new Error("Vui lòng đăng nhập.");
    headers[csrf.headerName] = csrf.token;
  }
  let response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      method,
      headers,
      credentials: "include",
      body:
        options.body && !isForm ? JSON.stringify(options.body) : options.body,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error(
      "Không kết nối được backend. Hãy kiểm tra dịch vụ Spring Boot.",
    );
  }
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) ?? {};
    if (response.status === 401 && path !== "/auth/login") {
      const notice = ["ACCOUNT_DEACTIVATED", "ACCOUNT_SUSPENDED"].includes(error.code) ? error.message : "";
      if (version === sessionVersion) {
        resetSession();
        expiredSessionVersion ??= version;
        window.dispatchEvent(new CustomEvent("auth-expired", { detail: notice }));
      } else if (notice && version === expiredSessionVersion) {
        window.dispatchEvent(new CustomEvent("auth-expired", { detail: notice }));
      }
    }
    if (version === sessionVersion && response.status === 403 && csrfRequest === tokenRequest) {
      csrfRequest = undefined;
    }
    const failure = new Error(
      error.message || `Yêu cầu thất bại (${response.status}).`,
    );
    failure.status = response.status;
    failure.fields = error.errors || undefined;
    throw failure;
  }
  if (isWrite && version === sessionVersion) pendingReads.clear();
  const result = response.status === 204 ? null : await (options.download ? response.blob() : response.json());
  if (path === "/auth/login" || path === "/auth/logout") {
    expiredSessionVersion = undefined;
    resetSession(path === "/auth/login" ? accountSessionKey(result) : null);
  } else if (version !== sessionVersion &&
      (!path.startsWith("/auth/") || path === "/auth/me" || path === "/auth/change-password")) {
    throw new DOMException("Phiên đăng nhập đã thay đổi.", "AbortError");
  } else if (path === "/auth/change-password") {
    invalidatePortalSession();
  } else if (path === "/auth/me" && accountSessionKey(result) !== currentAccountKey) {
    // Cookies are shared across tabs. Data and CSRF tokens belong to the previous account.
    expiredSessionVersion = undefined;
    resetSession(accountSessionKey(result));
  }
  return result;
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
