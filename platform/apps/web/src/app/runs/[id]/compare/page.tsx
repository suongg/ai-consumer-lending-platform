import { Workspace } from "@/features/Workspace";
export const metadata = { title: "So sánh phương án · Tín dụng tiêu dùng" };
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<{ rate?: string | string[] }>;
  params: Promise<{ id: string }>;
}) {
  const { rate } = await searchParams;
  return (
    <Workspace
      initialRate={typeof rate === "string" ? rate : undefined}
      id="S09"
      sk={(await params).id}
    />
  );
}
