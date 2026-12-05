"use client";

import Link from "next/link";
import { Fragment } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { JsonView, KeyValue } from "@/components/common/misc";
import { api, post } from "@/lib/api";
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatVnd,
} from "@/lib/format";
import { PROVIDER_LABEL, type Tone } from "@/lib/labels";

/** Một dòng kết quả đối soát sổ cái (một ngày / một lần đối chiếu toàn bộ / một lần quét tiền treo). */
export type DoiSoatNgay = {
  day: string;
  status: "khop" | "lech" | "loi";
  transferCount: number;
  accountCount: number;
  mismatchCount: number;
  summary: string;
  technicalDetail: string;
  checkedAt: string;
};

export type DoiSoatSoCai = {
  status: "khop" | "lech" | "loi" | "chua_doi_soat" | "khong_ro";
  healthy: boolean;
  lastClosedDay: string | null;
  days: DoiSoatNgay[];
  lastFullCheck: DoiSoatNgay | null;
  stuck: DoiSoatNgay | null;
};

type DoiSoatCong = {
  day: string;
  provider: string;
  gatewayStatus: "khop" | "lech" | "khong_ho_tro";
  ledgerStatus: "khop" | "lech";
  gatewayCount: number;
  gatewayTotalVnd: number;
  systemCount: number;
  systemTotalVnd: number;
  ledgerCount: number;
  ledgerTotalVnd: number;
  mismatchCount: number;
  summary: string;
  technicalDetail: string;
  checkedAt: string;
};

const KET_QUA: Record<string, [string, Tone]> = {
  khop: ["Khớp", "success"],
  lech: ["Lệch", "danger"],
  loi: ["Chưa đối soát được", "warning"],
  khong_ho_tro: ["Cổng chưa có báo cáo tự động", "muted"],
  chua_doi_soat: ["Chưa có ngày nào khép", "muted"],
  khong_ro: ["Chưa xem được kết quả", "muted"],
};

const ketQua = (s: string): [string, Tone] => KET_QUA[s] ?? [s, "muted"];

function ChiTietKyThuat({ json }: { json: string }) {
  let v: unknown = json;
  try {
    v = JSON.parse(json);
  } catch {
    // để nguyên chuỗi
  }
  return (
    <Collapsible>
      <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3" /> Chi tiết (dành cho đội kỹ thuật)
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2">
        <JsonView value={v} />
      </CollapsibleContent>
    </Collapsible>
  );
}

export default function DoiSoatPage() {
  const qc = useQueryClient();
  const soCai = useQuery({
    queryKey: ["reconciliation"],
    queryFn: () => api<DoiSoatSoCai>("/ledger/admin/reconciliation"),
    refetchInterval: 30000,
  });
  const cong = useQuery({
    queryKey: ["gateway-reconciliation"],
    queryFn: () =>
      api<DoiSoatCong[]>("/payments/admin/reconciliation", {
        query: { days: 30 },
      }),
    refetchInterval: 30000,
  });

  const chay = async (path: string, loiNhan: string) => {
    await post(path);
    toast.success(loiNhan);
    window.setTimeout(
      () => void qc.invalidateQueries({ queryKey: ["reconciliation"] }),
      5000,
    );
    window.setTimeout(
      () => void qc.invalidateQueries({ queryKey: ["gateway-reconciliation"] }),
      5000,
    );
  };

  const theoNgay = new Map<string, DoiSoatCong[]>();
  for (const r of cong.data ?? []) {
    const ds = theoNgay.get(r.day) ?? [];
    ds.push(r);
    theoNgay.set(r.day, ds);
  }

  return (
    <>
      <PageHeader
        title="Đối soát tiền"
        description="Hệ thống tự đối soát mỗi ngày sau nửa đêm: sổ sách nội bộ có cân không, tiền có nằm treo quá lâu không, và giao dịch với cổng thanh toán có khớp không. Mỗi chỗ lệch cần người xử lý được đưa vào Việc cần xử lý tay."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/viec-tay">Việc cần xử lý tay</Link>
          </Button>
        }
      />

      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Sổ sách nội bộ</CardTitle>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void chay(
                  "/ledger/admin/reconciliation/run",
                  "Đã yêu cầu đối soát — kết quả cập nhật sau ít phút.",
                )
              }
            >
              <RefreshCw className="size-4" /> Đối soát ngay
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void chay(
                  "/ledger/admin/reconciliation/run?full=true",
                  "Đã yêu cầu đối chiếu toàn bộ — có thể mất vài phút.",
                )
              }
            >
              Đối chiếu toàn bộ
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <QueryState query={soCai}>
            {(s) => (
              <>
                <KeyValue
                  items={[
                    [
                      "Kết quả chung",
                      <StatusBadge key="kq" entry={ketQua(s.status)} />,
                    ],
                    [
                      "Đã đối soát đến hết ngày",
                      s.lastClosedDay ? formatDate(s.lastClosedDay) : "—",
                    ],
                    [
                      "Đối chiếu toàn bộ gần nhất",
                      s.lastFullCheck ? (
                        <span key="tb">
                          <StatusBadge entry={ketQua(s.lastFullCheck.status)} />{" "}
                          {formatDateTime(s.lastFullCheck.checkedAt)} —{" "}
                          {s.lastFullCheck.summary}
                        </span>
                      ) : (
                        "Chưa chạy"
                      ),
                    ],
                    [
                      "Tiền nằm treo quá hạn",
                      s.stuck ? (
                        <span key="treo">
                          <StatusBadge
                            entry={
                              s.stuck.mismatchCount === 0
                                ? ["Không có", "success"]
                                : [
                                    `${s.stuck.mismatchCount} trường hợp`,
                                    "warning",
                                  ]
                            }
                          />{" "}
                          {s.stuck.summary}
                        </span>
                      ) : (
                        "Chưa quét"
                      ),
                    ],
                  ]}
                />
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ngày</TableHead>
                      <TableHead>Kết quả</TableHead>
                      <TableHead className="text-right">
                        Lần chuyển tiền
                      </TableHead>
                      <TableHead className="text-right">
                        Tài khoản có biến động
                      </TableHead>
                      <TableHead>Ghi chú</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {s.days.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="text-center text-muted-foreground"
                        >
                          Chưa có ngày nào được đối soát.
                        </TableCell>
                      </TableRow>
                    )}
                    {s.days.map((d) => (
                      <TableRow key={d.day}>
                        <TableCell>{formatDate(d.day)}</TableCell>
                        <TableCell>
                          <StatusBadge entry={ketQua(d.status)} />
                        </TableCell>
                        <TableCell className="text-right">
                          {formatNumber(d.transferCount)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatNumber(d.accountCount)}
                        </TableCell>
                        <TableCell className="max-w-md space-y-1 text-sm">
                          <p>{d.summary}</p>
                          {d.status !== "khop" && (
                            <ChiTietKyThuat json={d.technicalDetail} />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )}
          </QueryState>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Đối soát với cổng thanh toán</CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void chay(
                "/payments/admin/reconciliation/run",
                "Đã yêu cầu đối soát — kết quả cập nhật sau ít phút.",
              )
            }
          >
            <RefreshCw className="size-4" /> Đối soát ngay
          </Button>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">
            So ba nơi cho từng ngày: báo cáo của cổng thanh toán, lệnh nạp /
            lệnh rút thành công của hệ thống, và số tiền đã ghi vào ví.
          </p>
          <QueryState query={cong}>
            {() => (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ngày</TableHead>
                    <TableHead>Cổng</TableHead>
                    <TableHead>So với cổng</TableHead>
                    <TableHead>So với ví</TableHead>
                    <TableHead className="text-right">Cổng ghi</TableHead>
                    <TableHead className="text-right">Hệ thống ghi</TableHead>
                    <TableHead className="text-right">Ví ghi</TableHead>
                    <TableHead>Ghi chú</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {theoNgay.size === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="text-center text-muted-foreground"
                      >
                        Chưa có ngày nào được đối soát.
                      </TableCell>
                    </TableRow>
                  )}
                  {[...theoNgay.entries()].map(([ngay, ds]) => (
                    <Fragment key={ngay}>
                      {ds
                        .slice()
                        .sort((a, b) =>
                          a.provider === "*"
                            ? -1
                            : b.provider === "*"
                              ? 1
                              : a.provider.localeCompare(b.provider),
                        )
                        .map((r) => (
                          <TableRow
                            key={ngay + r.provider}
                            className={
                              r.provider === "*"
                                ? "bg-muted/40 font-medium"
                                : undefined
                            }
                          >
                            <TableCell>
                              {r.provider === "*" ? formatDate(ngay) : ""}
                            </TableCell>
                            <TableCell>
                              {r.provider === "*"
                                ? "Tất cả"
                                : (PROVIDER_LABEL[r.provider] ?? r.provider)}
                            </TableCell>
                            <TableCell>
                              <StatusBadge entry={ketQua(r.gatewayStatus)} />
                            </TableCell>
                            <TableCell>
                              <StatusBadge entry={ketQua(r.ledgerStatus)} />
                            </TableCell>
                            <TableCell className="text-right">
                              {r.gatewayStatus === "khong_ho_tro"
                                ? "—"
                                : `${formatNumber(r.gatewayCount)} · ${formatVnd(r.gatewayTotalVnd)}`}
                            </TableCell>
                            <TableCell className="text-right">{`${formatNumber(r.systemCount)} · ${formatVnd(r.systemTotalVnd)}`}</TableCell>
                            <TableCell className="text-right">{`${formatNumber(r.ledgerCount)} · ${formatVnd(r.ledgerTotalVnd)}`}</TableCell>
                            <TableCell className="max-w-sm space-y-1 text-sm">
                              <p>{r.summary}</p>
                              {r.mismatchCount > 0 && r.provider !== "*" && (
                                <ChiTietKyThuat json={r.technicalDetail} />
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            )}
          </QueryState>
        </CardContent>
      </Card>
    </>
  );
}
