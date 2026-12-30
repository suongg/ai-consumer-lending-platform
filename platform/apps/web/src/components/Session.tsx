"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { api, User } from "@/lib/api/client";
import { usePathname } from "next/navigation";
const Auth = createContext<User | null>(null);
export const useUser = () => useContext(Auth)!;
export function Session({ children }: { children: ReactNode }) {
  const route = usePathname();
  const [user, set] = useState<User | null>(null),
    [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    if (route === "/login" || route.startsWith("/login/")) {
      set(null);
      fail("");
      return;
    }
    api<User>("/me")
      .then((u) => {
        if (live) set(u);
      })
      .catch((e) => {
        if (!live) return;
        if (e.message === "401")
          location.replace("/login?next=" + encodeURIComponent(route));
        else fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [route]);
  if (route === "/login" || route.startsWith("/login/")) return children;
  if (!user)
    return (
      <main>
        <p role="status">{error || "Đang xác thực…"}</p>
        {error && <a href="/login">Về đăng nhập</a>}
      </main>
    );
  return <Auth.Provider value={user}>{children}</Auth.Provider>;
}
