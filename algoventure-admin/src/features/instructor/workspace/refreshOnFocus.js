export function refreshOnFocus(refresh, target = window) {
  target.addEventListener("focus", refresh);
  return () => target.removeEventListener("focus", refresh);
}
