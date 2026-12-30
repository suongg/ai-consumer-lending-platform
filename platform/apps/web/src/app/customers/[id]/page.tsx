import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Thông tin khách hàng · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S04" sk={(await params).id} />;
}
