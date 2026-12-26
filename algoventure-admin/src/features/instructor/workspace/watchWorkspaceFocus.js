// The workspace already loads on mount. Combine focus + visibility events
// into one trailing read, without delaying explicit refreshes after writes.
export function watchWorkspaceFocus(refresh) {
  let lastRefresh = Date.now();
  let timer;
  function schedule() {
    clearTimeout(timer);
    if (document.hidden) return;
    timer = setTimeout(() => {
      if (document.hidden) return;
      lastRefresh = Date.now();
      refresh();
    }, Math.max(250, lastRefresh + 5_000 - Date.now()));
  }
  window.addEventListener("focus", schedule);
  document.addEventListener("visibilitychange", schedule);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("focus", schedule);
    document.removeEventListener("visibilitychange", schedule);
  };
}
