import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Chi tiết khoản vay · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S14" sk={(await params).id} />;
}
