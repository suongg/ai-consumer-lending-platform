import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Phân tích tín dụng · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S07" sk={(await params).id} />;
}
