import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/api/apiClient.js";
import { translateToEnglish } from "../src/preferences/english.js";

test("API writes use server CSRF tokens and cookies; logout rotates the client token", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (path, options) => {
    calls.push({ path, options });
    if (path.endsWith("/csrf"))
      return Response.json({
        token: `token-${calls.length}`,
        headerName: "X-XSRF-TOKEN",
      });
    if (path.endsWith("/logout")) return new Response(null, { status: 204 });
    return Response.json({ id: "saved" });
  };
  try {
    await api("/instructor/classes", {
      method: "POST",
      body: { name: "Class" },
    });
    assert.equal(calls[0].path, "/api/auth/csrf");
    assert.equal(calls[1].options.credentials, "include");
    assert.equal(calls[1].options.headers["X-XSRF-TOKEN"], "token-1");
    assert.equal(calls[1].options.body, '{"name":"Class"}');
    await api("/auth/logout", { method: "POST" });
    const form = new FormData();
    form.append("title", "Notes");
    await api("/multipart", {
      method: "POST",
      body: form,
    });
    assert.equal(calls[3].path, "/api/auth/csrf");
    assert.equal(calls[4].options.body, form);
    assert.equal(calls[4].options.headers["Content-Type"], undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("API unauthorized responses revoke UI access and surface server validation messages", async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  globalThis.window = new EventTarget();
  let expired = false;
  window.addEventListener("auth-expired", () => {
    expired = true;
  });
  globalThis.fetch = async () =>
    Response.json({ message: "Please sign in" }, { status: 401 });
  try {
    await assert.rejects(
      api("/auth/me"),
      (error) => error.status === 401 && error.message === "Please sign in",
    );
    assert.equal(expired, true);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
});

test("an unauthorized JSON null response still expires the session", async (t) => {
  const { api: request } = await import("../src/api/apiClient.js?test=empty-unauthorized");
  const previousWindow = globalThis.window;
  const events = new EventTarget();
  globalThis.window = events;
  t.after(() => { globalThis.window = previousWindow; });
  const dispatch = t.mock.method(events, "dispatchEvent");
  t.mock.method(globalThis, "fetch", async () => Response.json(null, { status: 401 }));

  await assert.rejects(request("/auth/me"), {
    status: 401,
    message: "Yêu cầu thất bại (401).",
  });
  assert.equal(dispatch.mock.callCount(), 1);
  assert.equal(dispatch.mock.calls[0].arguments[0].type, "auth-expired");
});

test("a route without an API error message can display its HTTP status in English", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Not Found" }, { status: 404 }));

  await assert.rejects(api("/instructor/classes/class-1/join-code"), (error) => {
    assert.equal(error.status, 404);
    assert.equal(error.message, "Yêu cầu thất bại (404).");
    assert.equal(translateToEnglish(error.message), "Request failed (404).");
    return true;
  });
});

test("a write retries CSRF after incomplete token responses", async (t) => {
  const { api: request } = await import("../src/api/apiClient.js?test=incomplete-csrf");
  const responses = [null, { token: "   ", headerName: "X-CSRF" }, { token: "fresh" }, {
    token: "fresh", headerName: "X-CSRF",
  }];
  const sent = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/auth/csrf") return Response.json(responses.shift());
    sent.push(options.headers["X-CSRF"]);
    return new Response(null, { status: 204 });
  });

  const write = () => request("/write", { method: "POST" });
  for (let attempt = 0; attempt < 3; attempt++) {
    await assert.rejects(write(), { message: "Không kết nối được dịch vụ xác thực." });
  }
  assert.deepEqual(sent, []);
  await write();
  assert.deepEqual(sent, ["fresh"]);
});

test("changing a password preserves the session on validation errors and refreshes CSRF after success", async () => {
  const { api: request } = await import("../src/api/apiClient.js?test=password-change");
  const originalFetch = globalThis.fetch;
  const headers = [];
  let attempts = 0;
  let tokenFetches = 0;
  globalThis.fetch = async (path, options) => {
    if (path.endsWith("/csrf")) {
      return Response.json({ headerName: "X-XSRF-TOKEN", token: `token-${++tokenFetches}` });
    }
    headers.push(options.headers["X-XSRF-TOKEN"]);
    if (path.endsWith("/change-password") && ++attempts === 1) {
      return Response.json({ message: "Mật khẩu hiện tại không đúng." }, { status: 400 });
    }
    return new Response(null, { status: 204 });
  };
  try {
    const change = (currentPassword) => request("/auth/change-password", {
      method: "POST", body: { currentPassword, newPassword: "New@Test123" },
    });
    await assert.rejects(change("wrong"), { status: 400, message: "Mật khẩu hiện tại không đúng." });
    assert.equal(await change("Current@Test123"), null);
    await request("/auth/login", { method: "POST" });
    assert.deepEqual(headers, ["token-1", "token-1", "token-2"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a revoked Deactive session forwards the account notice", async () => {
  const { api: request } = await import("../src/api/apiClient.js?test=deactive-notice");
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const message = "Tài khoản của bạn đã bị vô hiệu hóa, vui lòng liên hệ Instructor.";
  globalThis.window = new EventTarget();
  let notice;
  window.addEventListener("auth-expired", (event) => { notice = event.detail; });
  const revoked = Promise.withResolvers();
  globalThis.fetch = async (path) => path === "/api/auth/me" ? revoked.promise : new Response(null, { status: 401 });
  try {
    const polling = request("/auth/me");
    await assert.rejects(request("/admin/users"), { status: 401 });
    assert.equal(notice, "");
    revoked.resolve(Response.json({ message, code: "ACCOUNT_DEACTIVATED" }, { status: 401 }));
    await assert.rejects(polling, { message, status: 401 });
    assert.equal(notice, message);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
});

test("concurrent writes share a CSRF request and a forbidden write refreshes it on the next attempt", async () => {
  const { api: request } = await import("../src/api/apiClient.js?test=csrf-concurrency");
  const originalFetch = globalThis.fetch;
  let tokenFetches = 0;
  const sent = [];
  globalThis.fetch = async (path, options) => {
    if (path === "/api/auth/csrf") {
      tokenFetches++;
      return Response.json({ headerName: "X-XSRF-TOKEN", token: `token-${tokenFetches}` });
    }
    sent.push([path, options.headers["X-XSRF-TOKEN"]]);
    return path.endsWith("/forbidden")
      ? Response.json({ message: "Forbidden" }, { status: 403 })
      : new Response(null, { status: 204 });
  };
  try {
    const first = request("/first", { method: "POST" });
    const second = request("/second", { method: "DELETE" });
    assert.deepEqual(await Promise.all([first, second]), [null, null]);
    assert.equal(tokenFetches, 1);
    assert.deepEqual(sent, [["/api/first", "token-1"], ["/api/second", "token-1"]]);
    await assert.rejects(request("/forbidden", { method: "POST" }), { status: 403 });
    assert.equal(sent.length, 3);
    await request("/retry", { method: "POST" });
    assert.equal(tokenFetches, 2);
    assert.deepEqual(sent.at(-1), ["/api/retry", "token-2"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a delayed unauthorized response from the old session does not expire a new login", async () => {
  const { api: request } = await import("../src/api/apiClient.js?test=session-version");
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const oldResponse = Promise.withResolvers();
  const events = new EventTarget();
  let expirations = 0;
  events.addEventListener("auth-expired", () => expirations++);
  globalThis.window = events;
  globalThis.fetch = async (path) => {
    if (path === "/api/auth/csrf") {
      return Response.json({ headerName: "X-XSRF-TOKEN", token: "fixture-token" });
    }
    if (path === "/api/auth/login") return Response.json({ id: "new-session" });
    if (path === "/api/old-request") return oldResponse.promise;
    return Response.json({ message: "Please sign in" }, { status: 401 });
  };
  try {
    const stale = request("/old-request");
    await request("/auth/login", { method: "POST" });
    oldResponse.resolve(Response.json({ message: "Previous session", code: "ACCOUNT_DEACTIVATED" }, { status: 401 }));
    await assert.rejects(stale, { message: "Previous session", status: 401 });
    assert.equal(expirations, 0);
    await assert.rejects(request("/auth/me"), { status: 401 });
    assert.equal(expirations, 1);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
});

test("a session check that discovers another account or role refreshes CSRF and ignores late data", async (t) => {
  const { api: request, accountSessionKey } = await import("../src/api/apiClient.js?test=cross-tab");
  const events = new EventTarget();
  t.mock.method(events, "dispatchEvent");
  const previousWindow = globalThis.window;
  globalThis.window = events;
  t.after(() => { globalThis.window = previousWindow; });

  let account = { id: "first", role: "admin" };
  let tokens = 0;
  const writes = [];
  const previousRead = Promise.withResolvers();
  const previousUnauthorized = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/auth/me") return Response.json(account);
    if (path === "/api/auth/csrf") return Response.json({ headerName: "X-CSRF", token: String(++tokens) });
    if (path === "/api/previous-read") return previousRead.promise;
    if (path === "/api/previous-unauthorized") return previousUnauthorized.promise;
    writes.push(options.headers["X-CSRF"]);
    return new Response(null, { status: 204 });
  });

  const readIdentity = async () => accountSessionKey(await request("/auth/me"));
  const write = () => request("/profile", { method: "PUT", body: { name: "Updated" } });
  const firstIdentity = await readIdentity();
  await write();
  const staleRead = request("/previous-read");
  const staleUnauthorized = request("/previous-unauthorized");

  account = { id: "second", role: "admin" };
  const secondIdentity = await readIdentity();
  assert.notEqual(secondIdentity, firstIdentity);
  await write();
  previousRead.resolve(Response.json({ id: "first" }));
  await assert.rejects(staleRead, { name: "AbortError" });
  previousUnauthorized.resolve(new Response(null, { status: 401 }));
  await assert.rejects(staleUnauthorized, { status: 401 });
  assert.equal(events.dispatchEvent.mock.callCount(), 0);
  assert.equal(await readIdentity(), secondIdentity);
  await write();

  account = { ...account, role: "instructor" };
  assert.notEqual(await readIdentity(), secondIdentity);
  await write();
  assert.deepEqual(writes, ["1", "2", "2", "3"]);
});

test("another tab's auth change supersedes an old poll and a write waiting for CSRF", async (t) => {
  const { api: request, invalidatePortalSession } = await import("../src/api/apiClient.js?test=cross-tab-race");
  const oldCheck = Promise.withResolvers();
  const oldToken = Promise.withResolvers();
  let polls = 0;
  let sentWrites = 0;
  t.mock.method(globalThis, "fetch", async (path) => {
    if (path === "/api/auth/me" && ++polls === 1) return oldCheck.promise;
    if (path === "/api/auth/me") return Response.json({ id: "second", role: "instructor" });
    if (path === "/api/auth/csrf") return oldToken.promise;
    sentWrites++;
    return new Response(null, { status: 204 });
  });
  const staleCheck = request("/auth/me");
  const staleWrite = request("/profile", { method: "PUT", body: { name: "Previous account" } });
  invalidatePortalSession();
  assert.deepEqual(await request("/auth/me"), { id: "second", role: "instructor" });
  oldCheck.resolve(Response.json({ id: "first", role: "admin" }));
  oldToken.resolve(Response.json({ headerName: "X-CSRF", token: "previous" }));
  await assert.rejects(staleCheck, { name: "AbortError" });
  await assert.rejects(staleWrite);
  assert.equal(sentWrites, 0);
});
