'use client';

import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from './qualityApi';

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  /** True while the current version is being fetched (first load or reload). */
  loading: boolean;
  reload: () => void;
}

/**
 * Fetch on mount + on reload(). State only changes from the promise callbacks
 * (never synchronously inside the effect); `loading` is derived from versions.
 * Pass a stable `fn` (module-level or memoized) — it is an effect dependency.
 * Previous data stays visible while reloading.
 */
export function useLoad<T>(fn: (() => Promise<T>) | null): Loaded<T> {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ v: number; data: T | null; error: string | null }>({
    v: -1,
    data: null,
    error: null,
  });

  useEffect(() => {
    if (!fn) return;
    let cancelled = false;
    fn().then(
      (data) => {
        if (!cancelled) setState({ v: version, data, error: null });
      },
      (e: unknown) => {
        if (!cancelled) setState((s) => ({ v: version, data: s.data, error: errorMessage(e) }));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [fn, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data: state.data, error: state.error, loading: fn != null && state.v !== version, reload };
}
