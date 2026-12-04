"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Eye } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PageHeader } from "@/components/common/page-header";
import { ActionDialog } from "@/components/common/action-dialog";
import { JsonView, KeyValue } from "@/components/common/misc";
import { Pager } from "@/components/common/pager";
import { Loading, QueryState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { UserName } from "@/components/common/user-name";
import { api, post } from "@/lib/api";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { FRAUD_TYPE, genericStatus } from "@/lib/labels";
import type { Paged, PublicProfile } from "@/lib/types";
import { useUrlPage, useUrlState } from "@/lib/use-url-state";

type Case = { id: string; type: string; projectId: string | null; userIds: string[]; evidence: Record<string, unknown>; status: string; createdAt: string; updatedAt: string; resolvedAt: string | null; note: string | null; blocked: boolean; penalties: { userId: string; points: number; before: number; after: number }[] };
type CaseDetail = Case & { users: { userId: string; submissions: number; medianWorkSeconds: number | null; reputation: number | null }[] };

const sec = (v: unknown) => (typeof v === "number" ? (v >= 3600 ? formatDuration(v) : `${formatNumber(v, v < 10 ? 1 : 0)} giây`) : "—");

/** Bằng chứng do hệ thống chống gian lận ghi lại, viết bằng lời. */
function Evidence({ ev }: { ev: Record<string, unknown> }) {
  const items: [ReactNode, ReactNode][] = [];
  if (typeof ev.secondsPerQuestion === "number") items.push(["Trung bình mỗi câu", sec(ev.secondsPerQuestion)]);
  if (typeof ev.thresholdSeconds === "number") items.push(["Dưới mức này bị coi là quá nhanh", sec(ev.thresholdSeconds)]);
  if (ev.projectMedianSeconds !== undefined) items.push(["Người khác trong dự án thường mất", sec(ev.projectMedianSeconds)]);
  if (typeof ev.answeredCount === "number") items.push(["Số câu đã trả lời", formatNumber(ev.answeredCount)]);
  if (typeof ev.streak === "number") items.push(["Chọn cùng một đáp án liên tiếp", `${formatNumber(ev.streak)} câu`]);
  if (ev.answer !== undefined) items.push(["Đáp án lặp lại", String(ev.answer)]);
  if (typeof ev.otherLabelersDistinctAnswers === "number") items.push(["Người khác chọn", `${ev.otherLabelersDistinctAnswers} đáp án khác nhau`]);
  if (typeof ev.client_ip === "string") items.push(["Cùng địa chỉ IP", ev.client_ip]);
  if (typeof ev.device_id === "string") items.push(["Cùng thiết bị", <span key="d" className="break-all">{ev.device_id}</span>]);
  if (typeof ev.accounts === "number") items.push(["Số tài khoản dùng chung", formatNumber(ev.accounts)]);
  if (typeof ev.windowSeconds === "number") items.push(["Trong khoảng", formatDuration(ev.windowSeconds)]);
  return items.length ? <KeyValue items={items} className="sm:grid-cols-1" /> : <p className="text-sm text-muted-foreground">Không có thông tin thêm.</p>;
}

function Detail({ id, onDone }: { id: string; onDone: () => void }) {
  const q = useQuery({ queryKey: ["fraud", id], queryFn: () => api<CaseDetail>(`/quality/admin/fraud-cases/${id}`) });
  const ids = q.data?.userIds ?? [];
  // Tên hiển thị cho ô chọn người bị trừ uy tín (hồ sơ nhiều tài khoản — có thể có người vô tội dùng chung mạng).
  const ten = useQuery({
    queryKey: ["public-profiles", ids],
    queryFn: () => api<PublicProfile[]>("/users/public", { query: { ids: ids.join(",") } }),
    enabled: ids.length > 1,
  });
  if (q.isPending) return <Loading />;
  if (!q.data) return null;
  const c = q.data;
  const tenCua = (u: string) => {
    const p = ten.data?.find((x) => x.userId === u);
    return p ? `${p.displayName} (@${p.username})` : "tài khoản " + u.slice(0, 8);
  };
  return (
    <div className="space-y-4 px-4 pb-6">
      <p className="text-sm">
        <b>{FRAUD_TYPE[c.type] ?? c.type}</b> ·{" "}
        {c.projectId ? (
          <Link href={`/admin/du-an/${c.projectId}`} className="text-primary hover:underline">
            xem dự án
          </Link>
        ) : (
          "không gắn dự án"
        )}{" "}
        · cập nhật {formatDateTime(c.updatedAt)}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tài khoản</TableHead>
            <TableHead>Lượt nộp</TableHead>
            <TableHead>Trung vị thời gian</TableHead>
            <TableHead>Uy tín</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {c.users.map((u) => (
            <TableRow key={u.userId}>
              <TableCell>
                <UserName id={u.userId} />
              </TableCell>
              <TableCell>{u.submissions}</TableCell>
              <TableCell>{u.medianWorkSeconds !== null ? `${formatNumber(u.medianWorkSeconds, 1)} giây` : "—"}</TableCell>
              <TableCell>{u.reputation ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {c.penalties.length > 0 && (
        <div className="space-y-1 text-sm">
          <p className="font-medium">Đã trừ uy tín</p>
          {c.penalties.map((p) => (
            <p key={p.userId}>
              <UserName id={p.userId} />: trừ {p.points} điểm ({p.before} → {p.after})
            </p>
          ))}
        </div>
      )}
      <div className="space-y-2">
        <p className="text-sm font-medium">Bằng chứng</p>
        <Evidence ev={c.evidence} />
        <Collapsible>
          <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ChevronRight className="size-3" /> Dữ liệu gốc (dành cho đội kỹ thuật)
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <JsonView value={c.evidence} />
          </CollapsibleContent>
        </Collapsible>
      </div>
      {c.status === "open" && (
        <div className="flex gap-2">
          <ActionDialog
            trigger={<Button variant="destructive">Xác nhận gian lận</Button>}
            title="Xác nhận gian lận"
            destructive
            description="Có thể khoá tài khoản, trừ uy tín, hoặc cả hai. Người bị trừ uy tín nhận được thông báo kèm ghi chú."
            fields={[
              { name: "note", label: "Ghi chú (lý do — người bị trừ uy tín sẽ đọc được)", type: "textarea", required: true },
              { name: "blockAccounts", label: "Khoá mọi tài khoản trong hồ sơ", type: "checkbox", defaultValue: true },
              {
                name: "penalty",
                label: "Trừ uy tín (số điểm)",
                type: "number",
                placeholder: "Để trống nếu không trừ",
                hint: "Từ 1 đến 100, thấp nhất về 0. Uy tín sẽ tăng dần lại khi người đó làm tốt các bài sau.",
              },
              ...(c.userIds.length > 1
                ? c.userIds.map((u) => ({ name: `tru_${u}`, label: `Trừ uy tín của ${tenCua(u)}`, type: "checkbox" as const, defaultValue: true }))
                : []),
            ]}
            onConfirm={async (v) => {
              const diem = String(v.penalty ?? "").trim();
              await post(`/quality/admin/fraud-cases/${id}/resolve`, {
                action: "confirm",
                note: v.note,
                blockAccounts: v.blockAccounts === true,
                reputationPenalty: diem ? Number(diem) : null,
                penalizedUserIds: diem && c.userIds.length > 1 ? c.userIds.filter((u) => v[`tru_${u}`] === true) : null,
              });
              onDone();
            }}
          />
          <ActionDialog
            trigger={<Button variant="outline">Bỏ qua</Button>}
            title="Bỏ qua hồ sơ"
            description="Hồ sơ cùng đối tượng không mở lại trong 7 ngày."
            fields={[{ name: "note", label: "Ghi chú", type: "textarea", required: true }]}
            onConfirm={async (v) => {
              await post(`/quality/admin/fraud-cases/${id}/resolve`, { action: "dismiss", note: v.note });
              onDone();
            }}
          />
        </div>
      )}
    </div>
  );
}

export default function FraudPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useUrlState("status", "open");
  const [type, setType] = useUrlState("type", "all");
  const [page, setPage] = useUrlPage();
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["fraud-cases", status, type, page], queryFn: () => api<Paged<Case>>("/quality/admin/fraud-cases", { query: { status, type: type === "all" ? undefined : type, page, pageSize: 20 } }) });
  return (
    <>
      <PageHeader
        title="Hồ sơ nghi gian lận"
        description="Hệ thống không tự khoá ai — chỉ mở hồ sơ để admin xem. Ngưỡng phát hiện chỉnh ở Cài đặt."
        actions={
          <>
            <Select value={type} onValueChange={(v) => { setType(v); setPage(1); }}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Mọi loại</SelectItem>
                {Object.entries(FRAUD_TYPE).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["open", "dismissed", "confirmed"].map((s) => (
                  <SelectItem key={s} value={s}>
                    {genericStatus(s)[0]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />
      <Card className="py-0">
        <CardContent className="px-0">
          <QueryState query={q} empty={(d) => d.items.length === 0}>
            {(d) => (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Loại</TableHead>
                      <TableHead>Tài khoản</TableHead>
                      <TableHead>Cập nhật</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.items.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="pl-4 font-medium">{FRAUD_TYPE[c.type] ?? c.type}</TableCell>
                        <TableCell className="text-sm">
                          {c.userIds.slice(0, 3).map((u) => (
                            <span key={u} className="mr-2">
                              <UserName id={u} />
                            </span>
                          ))}
                          {c.userIds.length > 3 && `+${c.userIds.length - 3}`}
                        </TableCell>
                        <TableCell>{formatDateTime(c.updatedAt)}</TableCell>
                        <TableCell>
                          <StatusBadge entry={genericStatus(c.status)} />
                          {c.blocked && <span className="ml-1 text-xs text-destructive">đã khoá</span>}
                          {c.penalties?.length > 0 && <span className="ml-1 text-xs text-destructive">đã trừ uy tín</span>}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="xs" variant="outline" onClick={() => setOpen(c.id)}>
                            <Eye /> Xem
                          </Button>
                        </TableCell>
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
      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Hồ sơ gian lận</SheetTitle>
          </SheetHeader>
          {open && (
            <Detail
              id={open}
              onDone={() => {
                setOpen(null);
                void qc.invalidateQueries({ queryKey: ["fraud-cases"] });
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
