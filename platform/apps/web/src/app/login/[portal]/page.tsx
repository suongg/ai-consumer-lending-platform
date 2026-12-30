import { notFound } from "next/navigation";
import { portals } from "@/lib/api/client";
import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Đăng nhập · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ portal: string }>;
}) {
  if (!Object.values(portals).includes((await params).portal)) notFound();
  return <Workspace id="S01" />;
}
