import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToReadableStream } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";

test("instructor deep links render their lazy routes with class and search filters", async t => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: "instructor-fixture",
      load(id) {
        if (id.endsWith("/shared/hooks/useApiDataWithErrorToast.js")) return `
          export const workspace = {};
          export const useApiDataWithErrorToast = (load, initial) =>
            ({ data: load.name === "getInstructorState" ? workspace : initial });
        `;
      },
    }],
  });
  globalThis.window = { history: { state: {} } };
  t.after(async () => { delete globalThis.window; await server.close(); });
  const { default: InstructorRoutes } = await server.ssrLoadModule("/src/routes/InstructorRoutes.jsx");
  const { AuthSessionContext } = await server.ssrLoadModule("/src/auth/AuthSessionContext.js");
  const { workspace } = await server.ssrLoadModule("/src/shared/hooks/useApiDataWithErrorToast.js");
  Object.assign(workspace, {
    topics: [], quizzes: [], classes: [{ id: "a", name: "Data Structures", level: "basic" }, { id: "b", name: "Graphs" }],
    students: ["a", "b"].map(id => ({ id, classId: id, name: id, email: id + "@example.test" })),
    assignments: [{ id: "work", classId: "a", title: "Stack practice", status: "Active", lessonIds: [] }],
    assignmentTemplates: Array.from({ length: 11 }, (_, id) => ({ id, title: "Cây " + id, algorithmIds: [] })),
  });
  const user = { id: "teacher", name: "Instructor", role: "instructor" };
  async function visit(path) {
    const stream = await renderToReadableStream(h(AuthSessionContext.Provider, { value: { user } },
      h(MemoryRouter, { initialEntries: ["/instructor/" + path] },
        h(Routes, null, h(Route, { path: "/instructor/*", element: h(InstructorRoutes) })))));
    await stream.allReady;
    return new Response(stream).text();
  }
  assert.match(await visit("classes"), /Data Structures/);
  assert.match(await visit("classes/a?tab=students"), /a@example.test/);
  const page = await visit("progress?classId=a");
  assert.match(page, /Stack practice/);
  assert.match(page, /a@example.test/);
  assert.doesNotMatch(page, /b@example.test/);
  assert.match(await visit("progress?classId=missing"), /Không tìm thấy lớp bạn phụ trách/);
  assert.match(await visit("classes/a/students/a/assignments/work"), /Đang tải kết quả/);
  assert.match(await visit("classes/a/assign?q=CÂY&page=1"), /Cây 10/);
  assert.match(await visit("challenges?q=missing"), /Không tìm thấy bộ thử thách phù hợp/);
  assert.match(await visit("quizzes"), /Chưa có bộ câu hỏi/);
});
