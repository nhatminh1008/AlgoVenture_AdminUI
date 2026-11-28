import { useText } from "../preferences/preferencesContext";
import { useEffect, useRef, useState } from "react";
import { getCurrentUser, login as loginRequest, logout as logoutRequest } from "./authService";
import BrandMark from "../shared/components/BrandMark";
import { accountSessionKey, api, invalidatePortalSession } from "../api/apiClient";
import { AuthSessionContext } from "./AuthSessionContext";

const portalAccessDenied = "Tài khoản của bạn không có quyền truy cập trang này.";
const hasPortalAccess = (account) => ["admin", "instructor"].includes(account?.role);
const sessionCheckCooldownMs = 60_000;

export function AuthProvider({ children }) {
  const text = useText();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sessionNotice, setSessionNotice] = useState("");
  const currentUser = useRef(null);
  const lastSessionCheckAt = useRef(-Infinity);
  const pendingLogin = useRef(false);
  const pendingLogout = useRef(null);
  const channel = useRef(null);
  const deferredSessionCheck = useRef(null);

  function applyUser(account) {
    currentUser.current = account;
    setUser(account);
  }

  function finishAuthChange() {
    const check = deferredSessionCheck.current;
    deferredSessionCheck.current = null;
    check?.();
  }

  useEffect(() => {
    let active = true;
    let latestCheck = null;
    const expired = (event) => {
      applyUser(null);
      if (event.detail) setSessionNotice(event.detail);
    };
    async function checkSession({ forced = false, initial = false } = {}) {
      if (!active || pendingLogin.current || pendingLogout.current) return;
      const now = performance.now();
      if (!forced && (latestCheck || document.hidden || now - lastSessionCheckAt.current < sessionCheckCooldownMs)) return;
      const check = {};
      latestCheck = check;
      lastSessionCheckAt.current = now;
      try {
        const account = await getCurrentUser();
        if (!active || latestCheck !== check || pendingLogin.current || pendingLogout.current) return;
        if (!hasPortalAccess(account)) {
          applyUser(null);
          setSessionNotice(portalAccessDenied);
        } else if (accountSessionKey(currentUser.current) !== accountSessionKey(account)) {
          setError("");
          setSessionNotice("");
          applyUser(account);
        }
      } catch (failure) {
        if (active && latestCheck === check && initial && failure.status !== 401 && failure.name !== "AbortError") {
          setError(failure.message);
        }
      } finally {
        if (active && latestCheck === check) {
          latestCheck = null;
          setLoading(false);
        }
      }
    }
    const recheck = () => { checkSession(); };
    const sessionChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("portal.auth") : null;
    channel.current = sessionChannel;
    function externalSessionChanged() {
      if (pendingLogin.current || pendingLogout.current) {
        deferredSessionCheck.current = externalSessionChanged;
        return;
      }
      invalidatePortalSession();
      if (currentUser.current) {
        applyUser(null);
        setLoading(true);
      }
      setError("");
      setSessionNotice("");
      checkSession({ forced: true, initial: true });
    }
    if (sessionChannel) sessionChannel.onmessage = externalSessionChanged;
    window.addEventListener("auth-expired", expired);
    document.addEventListener("visibilitychange", recheck);
    queueMicrotask(() => { if (active) checkSession({ forced: true, initial: true }); });
    return () => {
      active = false;
      window.removeEventListener("auth-expired", expired);
      document.removeEventListener("visibilitychange", recheck);
      sessionChannel?.close();
      channel.current = null;
      deferredSessionCheck.current = null;
    };
  }, []);

  async function login(email, password) {
    await pendingLogout.current;
    pendingLogin.current = true;
    invalidatePortalSession();
    try {
      const account = await loginRequest(email, password);
      if (!hasPortalAccess(account)) {
        await logoutRequest().catch(() => {});
        channel.current?.postMessage(null);
        throw new Error(portalAccessDenied);
      }
      setError("");
      setSessionNotice("");
      lastSessionCheckAt.current = performance.now();
      applyUser(account);
      channel.current?.postMessage(null);
      return account;
    } finally {
      pendingLogin.current = false;
      finishAuthChange();
    }
  }
  function logout() {
    if (!pendingLogout.current) {
      setError("");
      pendingLogout.current = logoutRequest()
        .then(() => {
          applyUser(null);
          channel.current?.postMessage(null);
        })
        .catch((failure) => setError(failure.message))
        .finally(() => {
          pendingLogout.current = null;
          finishAuthChange();
        });
    }
    return pendingLogout.current;
  }
  async function updateSessionProfile(profile) {
    if (accountSessionKey(profile) !== accountSessionKey(currentUser.current)) return false;
    if (profile.email !== currentUser.current.email) {
      await logout();
      if (currentUser.current && currentUser.current.id !== profile.id) return false;
      if (currentUser.current?.id === profile.id) applyUser(null);
      setSessionNotice("Đã cập nhật email. Vui lòng đăng nhập lại bằng email mới.");
      return false;
    }
    applyUser(profile);
    return true;
  }
  async function changePassword(currentPassword, newPassword) {
    await api("/auth/change-password", { method: "POST", body: { currentPassword, newPassword } });
    setError("");
    setSessionNotice("Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.");
    applyUser(null);
    channel.current?.postMessage(null);
  }
  if (loading)
    return (
      <div className="app-loading"><BrandMark /><p role="status"><span className="loading-dot" />{text("Đang kiểm tra đăng nhập…")}</p></div>
    );
  return (
    <AuthSessionContext.Provider key={accountSessionKey(user) ?? "signed-out"} value={{ user, login, logout, updateSessionProfile, changePassword, sessionNotice,
      clearSessionNotice: () => setSessionNotice("") }}>
      {error && (
        <p role="alert" className="bg-red-50 p-4 text-red-700">
          {error}{" "}
          <button onClick={() => setError("")} className="underline">
            {text("Đóng")}
          </button>
        </p>
      )}
      {children}
    </AuthSessionContext.Provider>
  );
}
