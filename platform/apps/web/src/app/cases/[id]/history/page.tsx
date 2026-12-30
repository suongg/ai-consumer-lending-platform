import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Lịch sử hồ sơ · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S12" sk={(await params).id} />;
}
