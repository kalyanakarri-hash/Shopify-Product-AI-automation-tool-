import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';

export function useResource<T>(path: string) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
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
        setFailed(false);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setFailed(true);
        console.error('Could not load', path, error);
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

  return { data, failed, refresh };
}
