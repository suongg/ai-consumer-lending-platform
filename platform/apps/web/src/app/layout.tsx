import type { ReactNode } from "react";
import { Session } from "@/components/Session";
import "./globals.css";
export const metadata = { title: "AI Consumer Lending Platform" };
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <Session>{children}</Session>
      </body>
    </html>
  );
}
