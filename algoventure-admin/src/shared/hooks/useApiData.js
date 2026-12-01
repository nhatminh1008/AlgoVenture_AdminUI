import { useCallback, useLayoutEffect, useRef, useState } from "react";

function stateFor(query, source, initialData) {
  return query?.source === source ? query : { source, data: initialData, error: "", loading: true };
}

export function useApiData(loadData, initial, onError) {
  const [initialData] = useState(() => initial);
  const [query, setQuery] = useState(null);
  const active = useRef({ source: null, requestId: 0 });

  const refresh = useCallback(async () => {
    const request = active.current;
    if (request.source !== loadData) return;
    const id = ++request.requestId;
    setQuery((previous) => ({ ...stateFor(previous, loadData, initialData), loading: true }));
    try {
      const data = await loadData();
      if (id === request.requestId) setQuery({ source: loadData, data, error: "", loading: false });
    } catch (failure) {
      if (id === request.requestId) {
        const error = failure.message;
        setQuery((previous) => ({ ...stateFor(previous, loadData, initialData), error, loading: false }));
        onError?.(error);
      }
    }
  }, [loadData, initialData, onError]);

  const setData = useCallback((value) => {
    const request = active.current;
    if (request.source !== loadData) return;
    // A successful write supersedes any read already in flight.
    request.requestId++;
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
      request.requestId++;
    };
  }, [loadData, refresh]);

  const { data, error, loading } = stateFor(query, loadData, initialData);
  return { data, setData, error, loading, refresh };
}
