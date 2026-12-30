import { useEffect, useState } from "react";
import { api } from "./client";
export function useData<T>(url: string) {
  const [state, set] = useState<{ url: string; data?: T; error?: string }>({
    url: "",
  });
  useEffect(() => {
    const ctrl = new AbortController();
    api<T>(url, { signal: ctrl.signal })
      .then((data) => set({ url, data }))
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        if (e.message === "401")
          location.replace(
            "/login?next=" + encodeURIComponent(location.pathname),
          );
        else set({ url, error: e.message });
      });
    return () => ctrl.abort();
  }, [url]);
  return state.url === url ? state : { data: undefined, error: undefined };
}
