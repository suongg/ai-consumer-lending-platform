import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { api } from "@/lib/api/client";
type Config = { client_id: string; nonce: string };
type GoogleId = {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (result: { credential: string }) => void;
    auto_select: boolean;
  }): void;
  renderButton(
    element: HTMLElement,
    options: Record<string, string | number>,
  ): void;
};
export function GoogleLogin({
  login,
}: {
  login: (credential: string) => void;
}) {
  const [config, setConfig] = useState<Config>();
  const [failed, fail] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(login);
  useEffect(() => {
    callback.current = login;
  }, [login]);
  useEffect(() => {
    const ctrl = new AbortController();
    api<Config>("/google/config", { signal: ctrl.signal })
      .then(setConfig)
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, []);
  if (failed)
    return (
      <p role="status">
        Google chưa sẵn sàng. Hãy dùng mật khẩu hoặc tải lại trang.
      </p>
    );
  if (!config?.client_id) return null;
  return (
    <div
      style={{
        display: "grid",
        gap: 12,
        justifyItems: "center",
        marginTop: 20,
      }}
    >
      <span>Hoặc</span>
      <div ref={ref} />
      <Script
        src="https://accounts.google.com/gsi/client"
        onError={() => fail(true)}
        onReady={() => {
          const id = (
            window as Window & { google?: { accounts: { id: GoogleId } } }
          ).google?.accounts.id;
          if (!id || !ref.current) {
            fail(true);
            return;
          }
          id.initialize({
            ...config,
            auto_select: false,
            callback: (r) => callback.current(r.credential),
          });
          id.renderButton(ref.current, {
            type: "standard",
            theme: "outline",
            size: "large",
            locale: "vi",
            text: "signin_with",
            shape: "rectangular",
          });
        }}
      />
    </div>
  );
}
