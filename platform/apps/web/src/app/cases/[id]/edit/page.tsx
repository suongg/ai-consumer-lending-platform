import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Bổ sung hồ sơ · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S06" sk={(await params).id} />;
}
