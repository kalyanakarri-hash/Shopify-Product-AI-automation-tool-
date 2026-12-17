import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiFetch } from './api';

export type ResourceIssue = { path: string; status?: number; time: Date; invalidResponse: boolean };

export function useResource<T>(path: string) {
  const [data, setData] = useState<T>();
  const [issue, setIssue] = useState<ResourceIssue>();
  const current = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    try {
      const result = await apiFetch<T>(path, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setData(result);
        setIssue(undefined);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setIssue({
          path: path.split('?')[0],
          status: error instanceof ApiError ? error.status : undefined,
          time: new Date(),
          invalidResponse: error instanceof SyntaxError,
        });
      }
    }
  }, [path]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      current.current?.abort();
    };
  }, [refresh]);

  return { data, issue, refresh };
}
