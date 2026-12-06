"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { ActionDialog } from "@/components/common/action-dialog";
import { CopyButton } from "@/components/common/misc";
import { Pager } from "@/components/common/pager";
import { QueryState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { UserName } from "@/components/common/user-name";
import { api, post } from "@/lib/api";
import { formatDateTime, formatVnd } from "@/lib/format";
import { PAYOUT_STATUS, payoutStatus } from "@/lib/labels";
import type { Paged } from "@/lib/types";
import { useUrlPage, useUrlState } from "@/lib/use-url-state";

type Payout = {
  id: string;
  labelerId: string;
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

export default function AdminPayoutsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useUrlState("status", "requested");
  const [page, setPage] = useUrlPage();
  const q = useQuery({
    queryKey: ["admin-payouts", status, page],
    queryFn: () => api<PayoutPage>("/payments/admin/payouts", { query: { status, page, pageSize: 20 } }),
  });
  const done = () => {
    void qc.invalidateQueries({ queryKey: ["admin-payouts"] });
    void qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
  };
  const choChuyen = status === "requested";
  return (
    <>
      <PageHeader
        title="Chi tiền rút"
        description="Lệnh rút đã duyệt chờ bạn chuyển khoản. Chuyển đúng số tiền tới tài khoản người nhận ở ngân hàng, rồi bấm “Đã chuyển” kèm mã giao dịch. Không chuyển được (sai số tài khoản…) thì bấm “Không chuyển được” — tiền tự về lại ví người nhận."
        actions={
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
                      <TableHead className="pl-4">Người nhận</TableHead>
                      <TableHead className="text-right">Số tiền chuyển</TableHead>
                      <TableHead>Tài khoản nhận</TableHead>
                      <TableHead>{choChuyen ? "Xin rút lúc" : "Xử lý lúc"}</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      {!choChuyen && <TableHead>Mã giao dịch / lý do</TableHead>}
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.items.map((x) => (
                      <TableRow key={x.id}>
                        <TableCell className="pl-4">
                          <UserName id={x.labelerId} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            {formatVnd(x.amountVnd)} {choChuyen && <CopyButton value={String(x.amountVnd)} />}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1">
                            <code className="text-xs">{x.bankAccount}</code> <CopyButton value={x.bankAccount} />
                          </span>
                        </TableCell>
                        <TableCell>{formatDateTime(choChuyen ? x.createdAt : x.completedAt)}</TableCell>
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
                                onConfirm={async (v) => { await post(`/payments/admin/payouts/${x.id}/paid`, { bankTxnRef: v.bankTxnRef }); done(); }}
                                successMessage="Đã ghi nhận chuyển tiền — người nhận sẽ được báo"
                              />
                              <ActionDialog
                                trigger={<Button size="xs" variant="outline"><X /> Không chuyển được</Button>}
                                title="Không chuyển được tiền"
                                description="Toàn bộ số tiền sẽ về lại ví người nhận; họ thấy lý do bạn ghi."
                                destructive
                                fields={[{ name: "reason", label: "Lý do", type: "textarea", required: true, placeholder: "Số tài khoản không tồn tại" }]}
                                onConfirm={async (v) => { await post(`/payments/admin/payouts/${x.id}/fail`, { reason: v.reason }); done(); }}
                                successMessage="Đã hoàn tiền về ví người nhận"
                              />
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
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
        </CardContent>
      </Card>
    </>
  );
}
