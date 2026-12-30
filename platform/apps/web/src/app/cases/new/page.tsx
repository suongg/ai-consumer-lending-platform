"use client";
import { Applications } from "@/features/Applications";
import { Shell } from "@/components/Shell";
import { useUser } from "@/components/Session";
export default function NewCase() {
  const user = useUser();
  return (
    <Shell n={6}>
      {user.role === "OFFICER" ? (
        <Applications />
      ) : (
        <p>Chỉ nhân viên tín dụng được tạo hồ sơ.</p>
      )}
    </Shell>
  );
}
