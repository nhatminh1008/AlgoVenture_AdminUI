import test from "node:test";
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";
import { useApiData } from "../src/shared/hooks/useApiData.js";

test("focusing a quiz review fetches the parent then exactly one current attempt", async t => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { ReportLoad } = await server.ssrLoadModule("/src/features/instructor/reports/ProgressReporting.jsx");

  // React only mounts a loading paragraph. Use a local event target instead of a browser.
  const document = new EventTarget();
  class Element extends EventTarget {
    nodeType = 1;
    ownerDocument = document;
    tagName = "DIV";
    style = {};
    appendChild() {}
    removeChild() {}
    setAttribute() {}
  }
  document.createElement = () => new Element();
  document.defaultView = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
  globalThis.window = document.defaultView;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(new Element());
  t.after(async () => {
    await act(async () => root.unmount());
    delete globalThis.window;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  const calls = [], seen = [];
  const parent = Promise.withResolvers();
  let child = Promise.withResolvers();
  let delayed = false;
  function history() {
    calls.push("history");
    return delayed ? parent.promise : {};
  }
  function attempt() {
    calls.push("attempt");
    return delayed ? child.promise : "original";
  }
  function Attempt() {
    const request = useApiData(attempt, null);
    return createElement(ReportLoad, { request }, data => {
      seen.push(data);
      return null;
    });
  }
  function History() {
    const request = useApiData(history, null);
    return createElement(ReportLoad, { request }, () => createElement(Attempt));
  }
  await act(async () => root.render(createElement(History)));
  assert.deepEqual(calls, ["history", "attempt"]);
  assert.deepEqual(seen, ["original"]);
  calls.length = seen.length = 0;
  delayed = true;
  await act(async () => window.dispatchEvent(new Event("focus")));
  assert.deepEqual(calls, ["history"]);
  await act(async () => parent.resolve({}));
  assert.deepEqual(calls, ["history", "attempt"]);
  assert.deepEqual(seen, []);
  await act(async () => child.resolve("updated"));
  assert.deepEqual(seen, ["updated"]);
  // A slow answer from the previous focus must not replace a newer response.
  child = Promise.withResolvers();
  await act(async () => window.dispatchEvent(new Event("focus")));
  delayed = false;
  await act(async () => window.dispatchEvent(new Event("focus")));
  assert.deepEqual(calls, ["history", "attempt", "history", "attempt", "history", "attempt"]);
  await act(async () => child.resolve("late"));
  assert.equal(seen.at(-1), "original");
});
