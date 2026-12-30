import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Quyết định thẩm định · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S10" sk={(await params).id} />;
}
