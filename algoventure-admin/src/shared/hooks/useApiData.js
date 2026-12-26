import { useCallback, useLayoutEffect, useRef, useState } from "react";

function stateFor(query, source, initialData) {
  return query?.source === source ? query : { source, data: initialData, error: "", loading: true };
}

export function useApiData(loadData, initial, onError) {
  const [initialData] = useState(() => initial);
  const [query, setQuery] = useState(null);
  const active = useRef({ source: null, controller: null });

  const refresh = useCallback(async () => {
    const request = active.current;
    if (request.source !== loadData) return;
    request.controller?.abort();
    const controller = new AbortController();
    request.controller = controller;
    setQuery((previous) => ({ ...stateFor(previous, loadData, initialData), loading: true }));
    try {
      const data = await loadData(controller.signal);
      if (!controller.signal.aborted) setQuery({ source: loadData, data, error: "", loading: false });
    } catch (failure) {
      if (!controller.signal.aborted) {
        const error = failure.message;
        setQuery((previous) => ({ ...stateFor(previous, loadData, initialData), error, loading: false }));
        onError?.(error);
      }
    } finally {
      if (request.controller === controller) request.controller = null;
    }
  }, [loadData, initialData, onError]);

  const setData = useCallback((value) => {
    const request = active.current;
    if (request.source !== loadData) return;
    // A successful write supersedes any read already in flight.
    request.controller?.abort();
    setQuery((previous) => ({
      source: loadData,
      data: typeof value === "function" ? value(stateFor(previous, loadData, initialData).data) : value,
      error: "",
      loading: false,
    }));
  }, [loadData, initialData]);

  useLayoutEffect(() => {
    const request = active.current;
    request.source = loadData;
    let mounted = true;
    // Strict Mode cleanup cancels the first scheduled request before it starts.
    queueMicrotask(() => {
      if (mounted) refresh();
    });
    return () => {
      mounted = false;
      request.source = null;
      request.controller?.abort();
    };
  }, [loadData, refresh]);

  const { data, error, loading } = stateFor(query, loadData, initialData);
  return { data, setData, error, loading, refresh };
}
