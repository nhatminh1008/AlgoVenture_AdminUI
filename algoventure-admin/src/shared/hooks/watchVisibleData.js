// The view owns initial loads and writes. Wait for each background read before scheduling the next.
export function watchVisibleData(refresh, { poll, paused }, target = window) {
  if (paused) return;
  const page = target.document;
  let stopped = false;
  let pending = false;
  let timer;

  function schedule() {
    if (poll && !stopped && !pending && page.visibilityState === "visible") {
      timer = target.setTimeout(read, 30_000);
    }
  }

  async function read() {
    target.clearTimeout(timer);
    if (stopped || pending || page.visibilityState !== "visible") return;
    pending = true;
    try {
      await refresh();
    } finally {
      pending = false;
      schedule();
    }
  }

  target.addEventListener("focus", read);
  target.addEventListener("online", read);
  page.addEventListener("visibilitychange", read);
  schedule();
  return () => {
    stopped = true;
    target.clearTimeout(timer);
    target.removeEventListener("focus", read);
    target.removeEventListener("online", read);
    page.removeEventListener("visibilitychange", read);
  };
}
