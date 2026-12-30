import { Workspace } from "@/features/Workspace";
export const metadata = { title: "So sánh phương án · Tín dụng tiêu dùng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace id="S09" sk={(await params).id} />;
}
