"use client";

import Link from "next/link";
import { AlertTriangle, Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Project } from "@/lib/types";

/**
 * Dải to ở đầu trang dự án khi dự án đang Nháp mà vừa bị trả về (từ chối / quá hạn / thiếu tiền ký quỹ).
 * Người thuê tự huỷ gửi duyệt (`owner_withdrew`) hoặc dự án chưa từng gửi thì không có dải.
 */
export function ReturnedBanner({ project: p }: { project: Project }) {
  if (p.status !== "draft" || !p.isOwner || !p.returnedBy) return null;
  const lanGui = (p.submissionRound ?? 0) > 1 ? <span className="mt-1 block text-xs opacity-80">Đây là lần gửi duyệt thứ {p.submissionRound}.</span> : null;
  if (p.returnedBy === "admin_rejected") {
    return (
      <Alert variant="destructive" className="mb-5">
        <AlertTriangle />
        <AlertTitle>Admin từ chối: {p.statusReason ?? "không ghi lý do"}.</AlertTitle>
        <AlertDescription>
          Sửa rồi gửi duyệt lại. Tiền ký quỹ đã hoàn về ví.
          {lanGui}
        </AlertDescription>
      </Alert>
    );
  }
  if (p.returnedBy === "approval_expired") {
    return (
      <Alert className="mb-5">
        <Info />
        <AlertTitle>Dự án chờ duyệt quá hạn nên đã về Nháp.</AlertTitle>
        <AlertDescription>
          Tiền ký quỹ đã hoàn về ví — gửi duyệt lại khi sẵn sàng.
          {lanGui}
        </AlertDescription>
      </Alert>
    );
  }
  if (p.returnedBy === "escrow_rejected") {
    return (
      <Alert variant="destructive" className="mb-5">
        <AlertTriangle />
        <AlertTitle>Chưa ký quỹ được nên dự án về Nháp</AlertTitle>
        <AlertDescription>
          {p.statusReason ?? "Số dư khả dụng chưa đủ để ký quỹ."}{" "}
          <Link href="/vi?tab=nap-tien" className="underline">
            Nạp thêm tiền
          </Link>
          {lanGui}
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}
