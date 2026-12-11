"use client";

import { Fragment, useState, type ReactNode } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronRight, Copy, Link2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { Field, KeyValue } from "@/components/common/misc";
import { ErrorState, Loading } from "@/components/common/states";
import { UserName } from "@/components/common/user-name";
import { api } from "@/lib/api";
import { formatBytes, formatDateTime, formatNumber } from "@/lib/format";

/**
 * Lịch sử request (kiến trúc 3.56, một bảng 3.57) — MỌI lần người dùng gọi vào hệ thống (ghi ở gateway) và MỌI lần hệ
 * thống gọi dịch vụ bên ngoài (cổng thanh toán, Turnstile, Google Safe Browsing, nhập dữ liệu ngoài, máy chủ email), giữ
 * NGUYÊN header + nội dung làm bằng chứng khi tra lại. Nội dung dạng file chỉ có mã băm + kích thước.
 * Mỗi dòng: các cột lọc (thời điểm, chiều, người dùng, mã thao tác, mã trả về) + phần gửi đi / nhận về nguyên văn.
 * Phân trang bằng con trỏ (bảng rất lớn — không đếm tổng): "Tải thêm" lấy các request cũ hơn.
 */

type Item = {
  id: string;
  time: string;
  direction: "in" | "out";
  userId: string;
  correlationId: string;
  status: number;
  protocol: string;
  from: string;
  to: string;
  service: string;
  clientIp: string;
  method: string;
  url: string;
  durationMs: number;
  error: string;
  requestBodyKind: string;
  requestBodySize: number;
  responseBodyKind: string;
  responseBodySize: number;
};
type Page = { items: Item[]; nextCursor: string | null };
/** Nội dung một phía: kind none | text (nguyên văn) | file (chỉ size + sha256) | text_large (chữ quá lớn — chỉ size + sha256). */
type Body = { kind: string; size: number; sha256: string; text?: string };
/** Header: danh sách cặp [tên, giá trị] — giữ thứ tự, header lặp lại giữ từng giá trị. */
type Side = { headers?: [string, string][]; content_type?: string; body?: Body };
type Detail = { summary: Item; request: Side | null; response: (Side & { status?: number }) | null };
type Filter = { direction: string; status: string; userId: string; correlationId: string; from: string; to: string };

const ALL = "__all";
const EMPTY: Filter = { direction: "", status: "", userId: "", correlationId: "", from: "", to: "" };
const LIMIT = 50;

const BEN_NGOAI: Record<string, string> = {
  "challenges.cloudflare.com": "Cloudflare Turnstile",
  "safebrowsing.googleapis.com": "Google Safe Browsing",
  "sandbox.vnpayment.vn": "VNPay",
  "test-payment.momo.vn": "MoMo",
  "sb-openapi.zalopay.vn": "ZaloPay",
};

function statusTone(s: number): string {
  if (s === 0) return "text-destructive";
  if (s >= 500) return "text-destructive";
  if (s >= 400) return "text-amber-600";
  return "text-emerald-600";
}

function statusText(i: Item): string {
  if (i.status === 0) return "Không có trả lời";
  if (i.protocol === "smtp") return i.status === 250 ? "Đã gửi" : String(i.status);
  return String(i.status);
}

function Chieu({ i }: { i: Item }) {
  if (i.direction === "in")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <ArrowDownLeft className="size-3.5" /> Vào
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400">
      <ArrowUpRight className="size-3.5" /> Ra
    </span>
  );
}

/** Ai gọi ai: người dùng (nếu đã đăng nhập) / IP → dịch vụ; hoặc dịch vụ của mình → bên ngoài. */
function TuDen({ i }: { i: Item }) {
  if (i.direction === "in")
    return (
      <span className="text-sm">
        {i.userId ? <UserName id={i.userId} /> : <span className="text-muted-foreground">Chưa đăng nhập</span>}
        <span className="block text-xs text-muted-foreground">{i.clientIp}</span>
      </span>
    );
  const host = i.to.split(":")[0];
  return (
    <span className="text-sm">
      {BEN_NGOAI[host] ?? (i.protocol === "smtp" ? "Máy chủ email" : i.to)}
      <span className="block text-xs text-muted-foreground">từ {i.from}</span>
    </span>
  );
}

function duongDan(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

function copy(text: string) {
  void navigator.clipboard.writeText(text).then(() => toast.success("Đã chép"));
}

/** Một phía (gửi đi / nhận về): header + nội dung. */
function Phia({ side }: { side: Side | null }) {
  const headers = side?.headers ?? [];
  const contentType = side?.content_type ?? "";
  const kind = side?.body?.kind ?? "none";
  const body = side?.body?.text ?? "";
  const size = side?.body?.size ?? 0;
  const sha = side?.body?.sha256 ?? "";
  let hien = body;
  if (kind === "text" && /json/i.test(contentType)) {
    try {
      hien = JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      hien = body;
    }
  }
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">Header</p>
        {headers.length > 0 ? (
          <div className="max-h-56 overflow-auto rounded-md bg-muted p-2 font-mono text-xs">
            {headers.map(([k, v], idx) => (
              <div key={idx} className="break-all">
                <span className="text-muted-foreground">{k}:</span> {v}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Không có</p>
        )}
      </div>
      <div>
        <p className="mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          Nội dung {contentType && <span className="font-normal">({contentType})</span>}
          {size > 0 && <span className="font-normal">· {formatBytes(size)}</span>}
        </p>
        {kind === "none" && <p className="text-xs text-muted-foreground">Không có nội dung</p>}
        {kind === "text" && (
          <div className="relative">
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{hien}</pre>
            <Button size="icon-xs" variant="ghost" className="absolute top-1 right-1" onClick={() => copy(body)} title="Chép nội dung">
              <Copy />
            </Button>
          </div>
        )}
        {(kind === "file" || kind === "text_large") && (
          <p className="text-xs text-muted-foreground">
            {kind === "file" ? "Nội dung dạng file" : "Nội dung chữ quá lớn"} — chỉ lưu mã băm SHA-256 để đối chiếu với file gốc:
          </p>
        )}
        {sha && kind !== "none" && <p className="mt-1 break-all font-mono text-xs">SHA-256: {sha}</p>}
      </div>
    </div>
  );
}

function ChiTiet({ id, onRelated }: { id: string; onRelated: (correlationId: string) => void }) {
  const q = useQuery({ queryKey: ["request-log", id], queryFn: () => api<Detail>(`/admin/requests/${id}`) });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const s = d.summary;
  return (
    <div className="space-y-4 py-2">
      <KeyValue
        items={[
          ["Địa chỉ", <span key="u" className="break-all font-mono text-xs">{s.method} {s.url}</span>],
          ["Thời gian xử lý", `${formatNumber(s.durationMs)} ms`],
          ["Dịch vụ ghi nhận", s.service],
          ["Gửi tới", s.to || "—"],
          ...(s.error ? ([["Lỗi", <span key="e" className="text-destructive">{s.error}</span>]] as [string, ReactNode][]) : []),
        ]}
      />
      <Tabs defaultValue="gui">
        <TabsList>
          <TabsTrigger value="gui">Gửi đi</TabsTrigger>
          <TabsTrigger value="nhan">Nhận về</TabsTrigger>
        </TabsList>
        <TabsContent value="gui">
          <Phia side={d.request} />
        </TabsContent>
        <TabsContent value="nhan">
          <Phia side={d.response} />
        </TabsContent>
      </Tabs>
      <div className="flex flex-wrap items-center gap-2">
        {s.correlationId && (
          <Button size="xs" variant="outline" onClick={() => onRelated(s.correlationId)}>
            <Link2 /> Xem các request cùng thao tác
          </Button>
        )}
        <span className="font-mono text-xs text-muted-foreground">mã {s.id}</span>
      </div>
    </div>
  );
}

export default function LichSuRequestPage() {
  const [form, setForm] = useState<Filter>(EMPTY);
  const [filter, setFilter] = useState<Filter>(EMPTY);
  const [open, setOpen] = useState<string | null>(null);

  const q = useInfiniteQuery({
    queryKey: ["request-logs", filter],
    queryFn: ({ pageParam }) =>
      api<Page>("/admin/requests", {
        query: {
          direction: filter.direction || undefined,
          status: filter.status || undefined,
          userId: filter.userId || undefined,
          correlationId: filter.correlationId || undefined,
          from: filter.from ? new Date(filter.from).toISOString() : undefined,
          to: filter.to ? new Date(filter.to).toISOString() : undefined,
          before: pageParam ?? undefined,
          limit: LIMIT,
        },
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const apply = (f: Filter) => {
    setForm(f);
    setFilter(f);
    setOpen(null);
  };
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader
        title="Nhật ký truy cập"
        description="Mọi lần người dùng gọi vào hệ thống và mọi lần hệ thống gọi dịch vụ bên ngoài (cổng thanh toán, kiểm tra link, gửi email…), giữ nguyên nội dung để làm bằng chứng khi tra lại. Lịch sử chỉ được thêm, không ai sửa hay xoá được; mỗi bản ghi giữ 30 ngày."
      />
      <form
        className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          apply(form);
        }}
      >
        <Field label="Chiều">
          <Select value={form.direction || ALL} onValueChange={(v) => setForm({ ...form, direction: v === ALL ? "" : v })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tất cả</SelectItem>
              <SelectItem value="in">Người dùng → hệ thống</SelectItem>
              <SelectItem value="out">Hệ thống → dịch vụ bên ngoài</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Kết quả">
          <Select value={form.status || ALL} onValueChange={(v) => setForm({ ...form, status: v === ALL ? "" : v })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tất cả</SelectItem>
              <SelectItem value="2xx">Thành công (2xx)</SelectItem>
              <SelectItem value="4xx">Bị từ chối (4xx)</SelectItem>
              <SelectItem value="5xx">Lỗi máy chủ (5xx)</SelectItem>
              <SelectItem value="0">Không có trả lời</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Mã người dùng">
          <Input placeholder="uuid" value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value.trim() })} />
        </Field>
        <Field label="Từ">
          <Input type="datetime-local" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
        </Field>
        <Field label="Đến">
          <Input type="datetime-local" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
        </Field>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            <Search /> Lọc
          </Button>
          <Button type="button" variant="ghost" onClick={() => apply(EMPTY)}>
            Xoá lọc
          </Button>
        </div>
      </form>
      {filter.correlationId && (
        <Alert className="mb-4">
          <Link2 />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Đang xem các request của cùng một thao tác (kể cả lời gọi ra dịch vụ bên ngoài mà thao tác đó gây ra).
            <Button size="xs" variant="ghost" onClick={() => apply({ ...form, correlationId: "" })}>
              <X /> Bỏ lọc
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <Card className="py-0">
        <CardContent className="px-0">
          {q.isLoading && <Loading />}
          {q.error && (
            <div className="p-4">
              <ErrorState error={q.error} onRetry={() => void q.refetch()} />
            </div>
          )}
          {!q.isLoading && !q.error && items.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">Không có request nào khớp bộ lọc.</p>}
          {items.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8 pl-4" />
                  <TableHead>Lúc</TableHead>
                  <TableHead>Chiều</TableHead>
                  <TableHead>Ai → đâu</TableHead>
                  <TableHead>Yêu cầu</TableHead>
                  <TableHead className="text-right">Kết quả</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((i) => {
                  const isOpen = open === i.id;
                  return (
                    <Fragment key={i.id}>
                      <TableRow className="cursor-pointer" onClick={() => setOpen(isOpen ? null : i.id)}>
                        <TableCell className="pl-4">{isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{formatDateTime(i.time)}</TableCell>
                        <TableCell>
                          <Chieu i={i} />
                        </TableCell>
                        <TableCell>
                          <TuDen i={i} />
                        </TableCell>
                        <TableCell className="max-w-md text-sm">
                          <span className="mr-1.5">
                            <Badge variant="outline" className="font-mono">
                              {i.protocol === "smtp" ? "EMAIL" : i.protocol === "websocket" ? "WS" : i.method}
                            </Badge>
                          </span>
                          <span className="break-all font-mono text-xs">{duongDan(i.url)}</span>
                        </TableCell>
                        <TableCell className={`text-right text-sm font-medium tabular-nums ${statusTone(i.status)}`}>
                          {statusText(i)}
                          <span className="block text-xs font-normal text-muted-foreground">{formatNumber(i.durationMs)} ms</span>
                        </TableCell>
                      </TableRow>
                      {isOpen && (
                        <TableRow>
                          <TableCell />
                          <TableCell colSpan={5}>
                            <ChiTiet id={i.id} onRelated={(c) => apply({ ...EMPTY, correlationId: c })} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {q.hasNextPage && (
            <div className="flex justify-center px-4 py-3">
              <Button variant="outline" size="sm" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
                {q.isFetchingNextPage ? "Đang tải…" : "Tải thêm (cũ hơn)"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
