import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { pendingDelivery } from "../src/features/instructor/assignments/deliveryIntent.js";
import { buildClassIndex } from "../src/features/instructor/workspace/classIndex.js";
import { instructorSearchChange } from "../src/features/instructor/workspace/useInstructorParams.js";

async function workspaceServer(t) {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: "workspace-fixture",
      load(id) {
        if (id.endsWith("/shared/hooks/useApiDataWithErrorToast.js")) return `
          export const state = { data: { classes: [], students: [], assignments: [], quizzes: [] } };
          export function useApiDataWithErrorToast(load) {
            return {
              data: state.data,
              setData: edit => { state.data = edit(state.data); },
              refresh: async () => {
                try { state.data = await load(); }
                catch (error) { state.error = error; }
              },
            };
          }
        `;
      },
    }],
  });
  t.after(() => server.close());
  return server;
}

test("remounting a quiz with a changed roster offers replay before another delivery", async t => {
  const server = await workspaceServer(t);
  const { default: QuizTemplateDeliveryPage } = await server.ssrLoadModule("/src/features/instructor/quizzes/QuizTemplateDeliveryPage.jsx");
  const { ClassroomContext } = await server.ssrLoadModule("/src/features/instructor/workspace/useClassrooms.js");
  const { AuthSessionContext } = await server.ssrLoadModule("/src/auth/AuthSessionContext.js");
  const { state } = await server.ssrLoadModule("/src/shared/hooks/useApiDataWithErrorToast.js");
  state.data = [{ id: "template", title: "Math", description: "", questions: [{
    id: "q", prompt: "Pick A", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
    correctOptionId: "a", explanation: "", points: 1,
  }] }];
  const stored = new Map();
  const sessionStorage = {
    get length() { return stored.size; },
    key: index => Array.from(stored.keys())[index],
    getItem: key => stored.get(key) ?? null,
    setItem: (key, id) => stored.set(key, id),
    removeItem: key => stored.delete(key),
  };
  globalThis.window = { history: { state: {} }, sessionStorage };
  t.after(() => { delete globalThis.window; });
  const workspace = buildClassIndex({
    classes: [{ id: "math", name: "Math" }, { id: "science", name: "Science" }],
    students: ["a", "b", "new"].map(id => ({ id, userId: id, classId: "math", name: id })),
    assignments: [], quizzes: [],
  });
  const mount = search => renderToStaticMarkup(
    createElement(AuthSessionContext.Provider, { value: { user: { id: "teacher" } } },
      createElement(ClassroomContext.Provider, { value: workspace },
        createElement(MemoryRouter, { initialEntries: ["/instructor/quizzes/template/assign?" + search] },
          createElement(Routes, null, createElement(Route, {
            path: "/instructor/quizzes/:templateId/assign", element: createElement(QuizTemplateDeliveryPage),
          }))))));
  const previous = pendingDelivery(sessionStorage, "teacher", "math", {
    quizTemplateId: "template", due: "2025-01-01", dueTime: "09:30", recipientUserIds: ["a", "b"],
  });
  pendingDelivery(sessionStorage, "teacher", "science", {
    quizTemplateId: "template", due: "2026-07-21", dueTime: "10:00", recipientUserIds: ["c"],
  });
  const original = "classId=science&from=quizzes";
  const navigation = { instructorParent: { to: "/instructor/quizzes", index: 2 } };
  const change = instructorSearchChange(original, navigation, { classId: "math" });
  assert.deepEqual(change.options, { replace: true, state: navigation });
  assert.equal(change.params.toString(), "classId=math&from=quizzes");
  const replay = mount(change.params);
  assert.match(replay, /Thử lại yêu cầu cũ/);
  assert.match(replay, /Giao lần mới/);
  assert.match(replay, /2025-01-01 09:30/);
  assert.doesNotMatch(replay, /Xác nhận giao quiz/);
  previous.acknowledge();
  assert.match(mount(change.params), /Xác nhận giao quiz/);
  assert.match(mount(original), /2026-07-21 10:00/);
  assert.doesNotMatch(mount(original), /Xác nhận giao quiz/);
});

test("quiz delivery survives a failed follow-up refresh and replay does not duplicate it", async t => {
  const server = await workspaceServer(t);
  const { ClassroomProvider } = await server.ssrLoadModule("/src/features/instructor/workspace/ClassroomContext.jsx");
  const { ClassroomContext } = await server.ssrLoadModule("/src/features/instructor/workspace/useClassrooms.js");
  const { AuthSessionContext } = await server.ssrLoadModule("/src/auth/AuthSessionContext.js");
  const { state } = await server.ssrLoadModule("/src/shared/hooks/useApiDataWithErrorToast.js");
  const readContext = t.mock.fn(() => null);
  renderToStaticMarkup(createElement(AuthSessionContext.Provider, { value: { user: { id: "teacher" } } },
    createElement(ClassroomProvider, null, createElement(ClassroomContext.Consumer, null, readContext))));
  const [workspace] = readContext.mock.calls[0].arguments;
  const published = { id: "delivery", status: "Published", classId: "math" };
  t.mock.method(globalThis, "fetch", async path => {
    if (path === "/api/auth/csrf") return Response.json({ headerName: "X-CSRF", token: "test" });
    if (path === "/api/instructor/classes/math/quiz-deliveries") return Response.json(published);
    return Response.json({ message: "Unavailable" }, { status: 503 });
  });
  const values = { quizTemplateId: "template", deliveryRequestId: "request" };
  assert.deepEqual(await workspace.deliverQuizTemplate("math", values), published);
  assert.equal(state.error.status, 503);
  assert.deepEqual(state.data.quizzes, [published]);
  await workspace.deliverQuizTemplate("math", values);
  assert.deepEqual(state.data.quizzes, [published]);
});
