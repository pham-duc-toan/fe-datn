"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/common/page-header";
import { Field, StatCard } from "@/components/common/misc";
import { api, ApiError, post } from "@/lib/api";
import { formatDate, formatNumber, formatVnd } from "@/lib/format";

/**
 * Tổng quan (kiến trúc 3.57): chỉ đọc bảng thống kê ngày đã tổng hợp sẵn — mỗi ngày ĐÃ QUA một dòng, tổng hợp lúc
 * 00:00 (hoặc khi admin bấm "Tổng hợp ngay"). Không tính hôm nay. Mỗi ngày chỉ có khi đủ số liệu của mọi nơi.
 */
type Counters = {
  newUsers: number;
  identitiesVerified: number;
  accountsBlocked: number;
  projectsPublished: number;
  projectsGraded: number;
  projectsCompleted: number;
  attemptsSubmitted: number;
  depositsVnd: number;
  withdrawalsVnd: number;
  labelerPayoutsVnd: number;
  fraudCasesConfirmed: number;
};

type Overview = Counters & {
  from: string;
  to: string;
  /** Dữ liệu đã tổng hợp tới HẾT ngày này; null = chưa có ngày nào. */
  aggregatedThrough: string | null;
  /** Hôm qua — ngày mới nhất có thể tổng hợp. */
  latestDay: string;
  /** Số ngày đã qua chưa tổng hợp (0 = đủ). */
  missingDays: number | null;
  daysWithData: number;
  daily: (Counters & { date: string; aggregatedAt: string; aggregatedBy: string })[];
};

type AggregateResult = { aggregatedThrough: string | null; latestDay: string; daysAdded: number; complete: boolean; message: string };

/** Ngày "YYYY-MM-DD" cộng n ngày (không lệch múi giờ). */
function congNgay(d: string, n: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** Loi tat toi tung trang duyet (hang doi duyet chung da bo — moi loai don duyet o trang rieng). */
const DUYET: { href: string; label: string }[] = [
  { href: "/admin/du-an", label: "Dự án chờ duyệt" },
  { href: "/admin/xac-minh", label: "Xác minh danh tính" },
  { href: "/admin/rut-tien", label: "Duyệt rút tiền" },
  { href: "/admin/chi-tien", label: "Chi tiền rút" },
  { href: "/admin/nap-tien", label: "Nạp chuyển khoản" },
  { href: "/admin/link", label: "Kiểm duyệt link" },
  { href: "/admin/link?tab=gioi-thieu", label: "Giới thiệu nghi lạm dụng" },
];

export default function AdminHome() {
  const qc = useQueryClient();
  // null = để máy chủ chọn: 30 ngày kết thúc ở ngày đã tổng hợp mới nhất.
  const [khoang, setKhoang] = useState<{ from: string; to: string } | null>(null);
  const ov = useQuery({
    queryKey: ["admin-overview", khoang?.from ?? "", khoang?.to ?? ""],
    queryFn: () => api<Overview>("/admin/stats/overview", { query: khoang ?? undefined }),
  });
  const o = ov.data;
  const tongHop = useMutation({
    mutationFn: () => post<AggregateResult>("/admin/stats/aggregate"),
    onSuccess: (kq) => {
      if (kq.complete) toast.success(kq.message);
      else toast.warning(kq.message);
      void qc.invalidateQueries({ queryKey: ["admin-overview"] });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) toast.info(e.detail ?? "Đang có một lượt tổng hợp khác chạy, thử lại sau ít phút.");
      else toast.error(e instanceof ApiError && e.detail ? e.detail : "Chưa tổng hợp được, thử lại sau ít phút.");
    },
  });
  const tu = khoang?.from ?? o?.from ?? "";
  const den = khoang?.to ?? o?.to ?? "";
  // Không chọn được ngày chưa tổng hợp (hôm nay luôn chưa có).
  const ngayToiDa = o?.aggregatedThrough ?? undefined;
  const conThieu = o?.missingDays ?? 0;

  return (
    <>
      <PageHeader
        title="Quản trị hệ thống"
        description={
          o
            ? o.aggregatedThrough
              ? `Dữ liệu tổng hợp tới hết ngày ${formatDate(o.aggregatedThrough)} (không tính hôm nay).`
              : "Chưa có ngày nào được tổng hợp."
            : undefined
        }
        actions={
          <div className="flex items-end gap-2">
            <Field label="Từ">
              <Input type="date" value={tu} max={den || ngayToiDa} onChange={(e) => e.target.value && setKhoang({ from: e.target.value, to: den })} />
            </Field>
            <Field label="Đến">
              <Input type="date" value={den} min={tu} max={ngayToiDa} onChange={(e) => e.target.value && setKhoang({ from: tu, to: e.target.value })} />
            </Field>
            <Button
              variant="outline"
              disabled={!o || tongHop.isPending || (o.aggregatedThrough !== null && conThieu === 0)}
              onClick={() => tongHop.mutate()}
              title={o && o.aggregatedThrough !== null && conThieu === 0 ? "Đã tổng hợp đủ tới hôm qua" : undefined}
            >
              <RefreshCw className={tongHop.isPending ? "animate-spin" : undefined} />
              Tổng hợp ngay
            </Button>
          </div>
        }
      />
      {o && o.aggregatedThrough && conThieu > 0 && (
        <Alert className="mb-6">
          <AlertTriangle />
          <AlertDescription>
            Còn {formatNumber(conThieu)} ngày chưa tổng hợp (
            {conThieu === 1
              ? `ngày ${formatDate(o.latestDay)}`
              : `từ ${formatDate(congNgay(o.aggregatedThrough, 1))} đến ${formatDate(o.latestDay)}`}
            ). Hệ thống tự tổng hợp lúc 00:00 và thử lại khi số liệu chưa đủ; bấm “Tổng hợp ngay” để làm ngay.
          </AlertDescription>
        </Alert>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Người dùng mới" value={formatNumber(o?.newUsers)} />
        <StatCard label="Dự án được đăng" value={formatNumber(o?.projectsPublished)} hint={`${formatNumber(o?.identitiesVerified)} người được xác minh danh tính`} />
        <StatCard label="Bài làm đã nộp" value={formatNumber(o?.attemptsSubmitted)} hint={`${formatNumber(o?.projectsGraded)} dự án chấm xong · ${formatNumber(o?.projectsCompleted)} hoàn thành`} />
        <StatCard label="Tiền nạp" value={formatVnd(o?.depositsVnd)} />
        <StatCard label="Trả người làm" value={formatVnd(o?.labelerPayoutsVnd)} hint="Thưởng bài đạt + doanh thu link + hoa hồng" />
        <StatCard label="Rút tiền" value={formatVnd(o?.withdrawalsVnd)} hint={`${formatNumber(o?.accountsBlocked)} khoá · ${formatNumber(o?.fraudCasesConfirmed)} gian lận`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Hoạt động theo ngày</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={(o?.daily ?? []).map((d) => ({ ...d, day: d.date.slice(5) }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="attemptsSubmitted" name="Bài nộp" stroke="var(--chart-1)" dot={false} />
                <Line type="monotone" dataKey="projectsGraded" name="Dự án chấm xong" stroke="var(--chart-2)" dot={false} />
                <Line type="monotone" dataKey="newUsers" name="Người dùng mới" stroke="var(--chart-4)" dot={false} />
                <Line type="monotone" dataKey="projectsPublished" name="Dự án được đăng" stroke="var(--chart-3)" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Việc cần duyệt</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              {DUYET.map((d) => (
                <Link key={d.href} href={d.href} className="flex items-center justify-between rounded px-1 py-0.5 hover:bg-muted">
                  <span>{d.label}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
