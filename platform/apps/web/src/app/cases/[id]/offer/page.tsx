import { Workspace } from "@/features/Workspace";
export const metadata = { title: "Phương án vay · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S11" sk={(await params).id} />;
}
