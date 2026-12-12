"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { ActionDialog } from "@/components/common/action-dialog";
import { CopyButton } from "@/components/common/misc";
import { Pager } from "@/components/common/pager";
import { QueryState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { UserName } from "@/components/common/user-name";
import { api, post } from "@/lib/api";
import { isApiError } from "@/lib/errors";
import { formatDateTime, formatVnd } from "@/lib/format";
import { PAYOUT_STATUS, payoutStatus } from "@/lib/labels";
import type { Paged } from "@/lib/types";
import { useUrlPage, useUrlState } from "@/lib/use-url-state";

type Payout = {
  id: string;
  labelerId: string;
  /** true = tài khoản người rút đang bị khoá; false = bình thường; null = chưa đọc được trạng thái lúc này. */
  accountLocked: boolean | null;
  accountLockReason: string | null;
  amountVnd: number;
  bankAccount: string;
  status: "requested" | "succeeded" | "failed";
  bankTxnRef: string | null;
  failureReason: string | null;
  reviewedBy: string | null;
  createdAt: string;
  completedAt: string | null;
};

/** Lich su (da chuyen / khong chuyen duoc) khong dem toan bo: backend tra hasMore, total chi la so da thay toi trang nay. */
type PayoutPage = Paged<Payout> & { hasMore?: boolean | null };

/** Trạng thái tài khoản người rút: bị khoá thì đỏ + rê chuột xem lý do; chưa đọc được thì "—". */
function AccountState({ x }: { x: Payout }) {
  if (x.accountLocked === true)
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="cursor-help font-medium text-destructive">Bị khoá</span>
        </TooltipTrigger>
        <TooltipContent>{x.accountLockReason?.trim() || "Tài khoản đang bị khoá"}</TooltipContent>
      </Tooltip>
    );
  if (x.accountLocked === false) return <span className="text-emerald-600">Đang hoạt động</span>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="cursor-help text-muted-foreground">—</span>
      </TooltipTrigger>
      <TooltipContent>Chưa lấy được trạng thái tài khoản</TooltipContent>
    </Tooltip>
  );
}

/** Bảng lệnh chi. `choChuyen` = đang xem hàng chờ (cột "Xin rút lúc", không cột kết quả). */
function PayoutTable({ items, choChuyen, onDone }: { items: Payout[]; choChuyen: boolean; onDone: () => void }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-4">Người nhận</TableHead>
          <TableHead>Trạng thái tài khoản</TableHead>
          <TableHead className="text-right">Số tiền chuyển</TableHead>
          <TableHead>Tài khoản nhận</TableHead>
          <TableHead>{choChuyen ? "Xin rút lúc" : "Xử lý lúc"}</TableHead>
          <TableHead>Trạng thái</TableHead>
          {!choChuyen && <TableHead>Mã giao dịch / lý do</TableHead>}
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((x) => (
          <TableRow key={x.id}>
            <TableCell className="pl-4">
              <UserName id={x.labelerId} />
            </TableCell>
            <TableCell>
              <AccountState x={x} />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              <span className="inline-flex items-center gap-1">
                {formatVnd(x.amountVnd)} {x.status === "requested" && <CopyButton value={String(x.amountVnd)} />}
              </span>
            </TableCell>
            <TableCell>
              <span className="flex items-center gap-1">
                <code className="text-xs">{x.bankAccount}</code> <CopyButton value={x.bankAccount} />
              </span>
            </TableCell>
            <TableCell>{formatDateTime(choChuyen ? x.createdAt : x.completedAt ?? x.createdAt)}</TableCell>
            <TableCell>
              <StatusBadge entry={payoutStatus(x.status)} />
            </TableCell>
            {!choChuyen && (
              <TableCell className="max-w-xs text-sm">
                {x.status === "succeeded" ? <code className="text-xs">{x.bankTxnRef}</code> : x.failureReason}
              </TableCell>
            )}
            <TableCell>
              {x.status === "requested" && (
                <div className="flex justify-end gap-1">
                  <ActionDialog
                    trigger={<Button size="xs"><Check /> Đã chuyển</Button>}
                    title={`Xác nhận đã chuyển ${formatVnd(x.amountVnd)}`}
                    description="Chỉ bấm sau khi ngân hàng báo chuyển thành công. Mỗi mã giao dịch chỉ dùng cho một lệnh."
                    fields={[{ name: "bankTxnRef", label: "Mã giao dịch ngân hàng", placeholder: "FT26120512345", required: true }]}
                    onConfirm={async (v) => { await post(`/payments/admin/payouts/${x.id}/paid`, { bankTxnRef: v.bankTxnRef }); onDone(); }}
                    successMessage="Đã ghi nhận chuyển tiền — người nhận sẽ được báo"
                  />
                  <ActionDialog
                    trigger={<Button size="xs" variant="outline"><X /> Không chuyển</Button>}
                    title={`Không chuyển — hoàn ${formatVnd(x.amountVnd)} về ví người rút`}
                    description="Toàn bộ số tiền về lại ví người rút ngay."
                    destructive
                    confirmLabel="Không chuyển"
                    fields={[
                      {
                        name: "reason",
                        label: "Lý do",
                        type: "textarea",
                        required: true,
                        placeholder: "Số tài khoản không tồn tại",
                        hint: "Người rút sẽ đọc lý do này trong thông báo — hãy viết bằng lời đơn giản, dễ hiểu.",
                      },
                    ]}
                    onConfirm={async (v) => { await post(`/payments/admin/payouts/${x.id}/fail`, { reason: v.reason }); onDone(); }}
                    successMessage="Đã hoàn tiền về ví người rút"
                  />
                </div>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function AdminPayoutsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useUrlState("status", "requested");
  const [page, setPage] = useUrlPage();
  const [locked, setLocked] = useUrlState("locked", "");
  // Mở từ thông báo "Lệnh rút … chưa được chuyển": /admin/chi-tien?id={withdrawalId}
  const [focusId, setFocusId] = useUrlState("id", "");
  const lockedOnly = locked === "1";
  const q = useQuery({
    queryKey: ["admin-payouts", status, page, lockedOnly],
    queryFn: () => api<PayoutPage>("/payments/admin/payouts", { query: { status, page, pageSize: 20, lockedOnly: lockedOnly ? true : undefined } }),
    retry: (n, e) => !isApiError(e, "du_lieu_tam_thoi_khong_doc_duoc") && n < 2,
  });
  const one = useQuery({
    queryKey: ["admin-payouts", "one", focusId],
    enabled: focusId !== "",
    queryFn: () => api<PayoutPage>("/payments/admin/payouts", { query: { id: focusId } }),
  });
  const done = () => {
    void qc.invalidateQueries({ queryKey: ["admin-payouts"] });
    void qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
  };
  const choChuyen = status === "requested";
  const khongLocDuoc = lockedOnly && isApiError(q.error, "du_lieu_tam_thoi_khong_doc_duoc");
  const focus = one.data?.items[0];
  return (
    <>
      <PageHeader
        title="Chi tiền rút"
        description="Lệnh rút đã duyệt chờ bạn chuyển khoản. Chuyển đúng số tiền tới tài khoản người nhận ở ngân hàng, rồi bấm “Đã chuyển” kèm mã giao dịch. Không chuyển được (sai số tài khoản…) thì bấm “Không chuyển” — tiền tự về lại ví người rút và họ đọc được lý do bạn ghi."
        actions={
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={lockedOnly} onCheckedChange={(c) => { setLocked(c === true ? "1" : ""); setPage(1); }} />
              Chỉ tài khoản bị khoá
            </label>
            <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PAYOUT_STATUS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v[0]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />
      {focusId !== "" && (
        <Card className="mb-4 border-primary py-0 ring-2 ring-primary/20">
          <CardContent className="px-0 py-3">
            <div className="flex items-center justify-between gap-2 px-4 pb-2">
              <p className="text-sm font-medium">Lệnh rút bạn vừa mở từ thông báo</p>
              <Button variant="outline" size="xs" onClick={() => setFocusId("")}>
                Bỏ lọc
              </Button>
            </div>
            <QueryState query={one} empty={(d) => d.items.length === 0} emptyTitle="Không tìm thấy lệnh rút này">
              {() => (focus ? <PayoutTable items={[focus]} choChuyen={focus.status === "requested"} onDone={done} /> : null)}
            </QueryState>
          </CardContent>
        </Card>
      )}
      <Card className="py-0">
        <CardContent className="px-0">
          {khongLocDuoc ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Chưa lọc được lúc này, thử lại sau.</p>
          ) : (
            <QueryState query={q} empty={(d) => d.items.length === 0}>
              {(d) => (
                <>
                  <PayoutTable items={d.items} choChuyen={choChuyen} onDone={done} />
                  <div className="px-4 pb-3">
                    {choChuyen ? (
                      <Pager page={d.page} pageSize={d.pageSize} total={d.total} onChange={setPage} />
                    ) : (
                      (d.page > 1 || d.hasMore) && (
                        <div className="flex items-center justify-between gap-2 pt-3 text-sm text-muted-foreground">
                          <span>Trang {d.page}</span>
                          <div className="flex gap-1">
                            <Button variant="outline" size="sm" disabled={d.page <= 1} onClick={() => setPage(d.page - 1)}>
                              <ChevronLeft /> Trước
                            </Button>
                            <Button variant="outline" size="sm" disabled={!d.hasMore} onClick={() => setPage(d.page + 1)}>
                              Sau <ChevronRight />
                            </Button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </>
              )}
            </QueryState>
          )}
        </CardContent>
      </Card>
    </>
  );
}
