"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PageHeader } from "@/components/common/page-header";
import { Field, StatCard } from "@/components/common/misc";
import { DateTimeInput } from "@/components/common/datetime-input";
import { Pager } from "@/components/common/pager";
import { QueryState } from "@/components/common/states";
import { api, ApiError, downloadFile } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatVnd } from "@/lib/format";
import type { Paged, ProjectListItem } from "@/lib/types";

type Summary = { depositedVnd: number; reservedVnd: number; rewardPaidVnd: number; gatePaidVnd: number; platformFeeVnd: number; refundedVnd: number };
type ProjectRow = {
  projectId: string;
  name: string;
  runFrom: string | null;
  runTo: string | null;
  running: boolean;
  reservedVnd: number;
  rewardPaidVnd: number;
  gatePaidVnd: number;
  platformFeeVnd: number;
  refundedVnd: number;
};
type MonthRow = { month: string; rewardPaidVnd: number; gatePaidVnd: number; platformFeeVnd: number };

const p2 = (n: number) => String(n).padStart(2, "0");
/** Ngày theo giờ máy (người dùng ở Việt Nam) → yyyy-MM-dd. */
const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** Ô ngày giờ trả "yyyy-MM-ddTHH:mm" → "yyyy-MM-dd". */
const ngayCua = (v: string) => v.slice(0, 10);

type Preset = "this" | "prev" | "custom";

/** Khoảng ngày [from, to] theo lựa chọn; tự chọn thiếu đầu nào thì trả null. */
function khoang(preset: Preset, tuTay: { from: string; to: string }): { from: string; to: string } | null {
  const now = new Date();
  if (preset === "this") return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  if (preset === "prev") return { from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
  if (!tuTay.from || !tuTay.to) return null;
  return { from: ngayCua(tuTay.from), to: ngayCua(tuTay.to) };
}

/** Ngày muộn nhất được xuất bản kê: tối đa 12 tháng lịch kể từ `from` (01/10 → 30/09 năm sau). */
function hanXuat(from: string): string {
  const [y, m, d] = from.split("-").map(Number);
  return ymd(new Date(y + 1, m - 1, d - 1));
}

const hienThang = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;

function thoiGianChay(r: ProjectRow): string {
  if (!r.runFrom) return "—";
  return `${formatDate(r.runFrom)} – ${r.running || !r.runTo ? "nay" : formatDate(r.runTo)}`;
}

export default function SpendingPage() {
  const [preset, setPreset] = useState<Preset>("this");
  const [tuTay, setTuTay] = useState({ from: "", to: "" });
  const [projectId, setProjectId] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const range = khoang(preset, tuTay);
  const sai = range !== null && range.from > range.to;
  const dung = range !== null && !sai;
  const base = dung ? { from: range.from, to: range.to, projectId: projectId || undefined } : null;

  // Ba phần gọi song song, lỗi phần nào báo phần đó.
  const summary = useQuery({ queryKey: ["spending", "summary", base], queryFn: () => api<Summary>("/ledger/me/spending/summary", { query: base! }), enabled: dung });
  const projects = useQuery({
    queryKey: ["spending", "projects", base, page],
    queryFn: () => api<Paged<ProjectRow>>("/ledger/me/spending/projects", { query: { ...base!, page, pageSize: 20 } }),
    enabled: dung,
  });
  // Biểu đồ luôn 12 tháng gần nhất (khoảng riêng), chỉ đổi theo dự án đang lọc.
  const now = new Date();
  const chartRange = { from: ymd(new Date(now.getFullYear(), now.getMonth() - 11, 1)), to: ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  const monthly = useQuery({
    queryKey: ["spending", "monthly", chartRange, projectId],
    queryFn: () => api<{ items: MonthRow[] }>("/ledger/me/spending/monthly", { query: { ...chartRange, projectId: projectId || undefined } }),
  });
  const myProjects = useQuery({
    queryKey: ["projects", "mine", "for-spending"],
    queryFn: () => api<Paged<ProjectListItem>>("/projects", { query: { mine: true, page: 1, pageSize: 100 } }),
  });

  const hanMax = dung ? hanXuat(range.from) : null;
  const quaDai = dung && hanMax !== null && range.to > hanMax;

  async function exportStatement() {
    if (!base) return;
    setExporting(true);
    try {
      await downloadFile("/ledger/me/spending/statement", base, "bang-ke-chi-tieu.pdf");
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) toast.error("Bạn xuất quá nhiều lần, thử lại sau ít phút.");
      else toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  const s = summary.data;
  return (
    <>
      <PageHeader
        title="Thống kê chi tiêu"
        description="Bạn đã nạp, ký quỹ, trả thưởng và hoàn về ví bao nhiêu — theo khoảng thời gian và từng dự án."
        actions={
          <Button onClick={() => void exportStatement()} disabled={!dung || quaDai || exporting}>
            {exporting ? <Loader2 className="animate-spin" /> : <Receipt />} Xuất hoá đơn
          </Button>
        }
      />

      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-end gap-4">
          <Field label="Khoảng thời gian">
            <ToggleGroup
              type="single"
              variant="outline"
              value={preset}
              onValueChange={(v) => {
                if (v) {
                  setPreset(v as Preset);
                  setPage(1);
                }
              }}
            >
              <ToggleGroupItem value="this">Tháng này</ToggleGroupItem>
              <ToggleGroupItem value="prev">Tháng trước</ToggleGroupItem>
              <ToggleGroupItem value="custom">Tự chọn</ToggleGroupItem>
            </ToggleGroup>
          </Field>
          {preset === "custom" && (
            <>
              <Field label="Từ ngày">
                <DateTimeInput
                  value={tuTay.from}
                  onChange={(v) => {
                    setTuTay((x) => ({ ...x, from: v }));
                    setPage(1);
                  }}
                  className="w-44"
                />
              </Field>
              <Field label="Đến ngày">
                <DateTimeInput
                  value={tuTay.to}
                  onChange={(v) => {
                    setTuTay((x) => ({ ...x, to: v }));
                    setPage(1);
                  }}
                  className="w-44"
                />
              </Field>
            </>
          )}
          <Field label="Dự án">
            <select
              className="h-9 w-56 rounded-md border bg-background px-2 text-sm"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả dự án</option>
              {(myProjects.data?.items ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          {range && (
            <p className="pb-2 text-sm text-muted-foreground">
              {formatDate(range.from)} – {formatDate(range.to)}
            </p>
          )}
        </CardContent>
        {(sai || quaDai || !range) && (
          <CardContent className="-mt-2 text-sm">
            {!range && <p className="text-muted-foreground">Chọn từ ngày và đến ngày để xem.</p>}
            {sai && <p className="text-destructive">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>}
            {quaDai && <p className="text-destructive">Mỗi lần xuất hoá đơn tối đa 12 tháng (đến {formatDate(hanMax!)} nếu bắt đầu từ {formatDate(range!.from)}). Xem trên màn hình thì không giới hạn như vậy.</p>}
          </CardContent>
        )}
      </Card>

      {dung && (
        <div className="space-y-6">
          <QueryState query={summary}>
            {() => (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <StatCard label="Đã nạp" value={formatVnd(s?.depositedVnd)} hint={projectId ? "Tiền nạp không thuộc dự án nào nên luôn là 0 khi chọn một dự án" : undefined} />
                <StatCard label="Đã ký quỹ" value={formatVnd(s?.reservedVnd)} hint="Mỗi lần gửi duyệt tính một lần" />
                <StatCard label="Đã trả thưởng cho người làm" value={formatVnd(s?.rewardPaidVnd)} />
                <StatCard label="Đã trả cổng link" value={formatVnd(s?.gatePaidVnd)} />
                <StatCard label="Phí nền tảng" value={formatVnd(s?.platformFeeVnd)} />
                <StatCard label="Đã hoàn về ví" value={formatVnd(s?.refundedVnd)} />
              </div>
            )}
          </QueryState>

          <Card>
            <CardHeader>
              <CardTitle>Chi theo tháng</CardTitle>
              <CardDescription>12 tháng gần nhất{projectId ? ", riêng dự án đang chọn" : ""}: thưởng, cổng link và phí nền tảng.</CardDescription>
            </CardHeader>
            <CardContent>
              <QueryState query={monthly}>
                {(d) => (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d.items.map((m) => ({ ...m, label: hienThang(m.month) }))}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" fontSize={11} />
                        <YAxis fontSize={11} tickFormatter={(v) => (v >= 1_000_000 ? `${Math.round(v / 100_000) / 10}tr` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                        <Tooltip formatter={(v) => formatVnd(Number(v))} labelFormatter={(l) => `Tháng ${l}`} />
                        <Legend />
                        <Bar dataKey="rewardPaidVnd" name="Thưởng" stackId="a" fill="var(--chart-1)" />
                        <Bar dataKey="gatePaidVnd" name="Cổng link" stackId="a" fill="var(--chart-2)" />
                        <Bar dataKey="platformFeeVnd" name="Phí nền tảng" stackId="a" fill="var(--chart-3)" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </QueryState>
            </CardContent>
          </Card>

          <Card className="py-0">
            <CardHeader className="pt-6">
              <CardTitle>Theo dự án</CardTitle>
              <CardDescription>Dự án mới phát sinh gần nhất xếp trước.</CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <QueryState query={projects} empty={(d) => d.items.length === 0} emptyTitle="Chưa có khoản chi nào trong khoảng này">
                {(d) => (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="pl-4">Dự án</TableHead>
                          <TableHead>Thời gian chạy</TableHead>
                          <TableHead className="text-right">Thưởng đã trả</TableHead>
                          <TableHead className="text-right">Cổng link</TableHead>
                          <TableHead className="text-right">Phí nền tảng</TableHead>
                          <TableHead className="pr-4 text-right">Hoàn lại</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {d.items.map((r) => (
                          <TableRow key={r.projectId}>
                            <TableCell className="pl-4 font-medium">{r.name}</TableCell>
                            <TableCell className="text-sm text-muted-foreground">{thoiGianChay(r)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatVnd(r.rewardPaidVnd)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatVnd(r.gatePaidVnd)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatVnd(r.platformFeeVnd)}</TableCell>
                            <TableCell className="pr-4 text-right tabular-nums">{formatVnd(r.refundedVnd)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <div className="px-4 pb-3">
                      <Pager page={d.page} pageSize={d.pageSize} total={d.total} onChange={setPage} />
                    </div>
                  </>
                )}
              </QueryState>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
