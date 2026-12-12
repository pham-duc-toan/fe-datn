"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ActionDialog } from "@/components/common/action-dialog";
import { Pager } from "@/components/common/pager";
import { QueryState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { api, post } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { genericStatus, REPORT_REASON } from "@/lib/labels";
import type { Project, ReportedSample, ReportedSamplePage, Sample } from "@/lib/types";
import { SampleThumb } from "./data-tab";

const PAGE_SIZE = 20;

/** Dựng lại dạng Sample để dùng chung khung xem trước (ảnh thu nhỏ / chữ / âm thanh / video) với màn Dữ liệu. */
function asSample(r: ReportedSample): Sample {
  return {
    id: r.sampleId,
    modality: r.modality,
    originalName: r.sampleName,
    sizeBytes: null,
    fileUrl: r.fileUrl,
    content: r.content,
    question: r.question,
    metadata: r.metadata,
    ingestState: "ready",
  };
}

/** "Ảnh hỏng ×3 · Câu hỏi không rõ ×1" */
function reasonsText(r: ReportedSample): string {
  return r.reasons.map((x) => `${REPORT_REASON[x.reason] ?? x.reason} ×${x.count}`).join(" · ");
}

export function ReportsTab({ project: p }: { project: Project }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["reports", p.id, status, page],
    queryFn: () => api<ReportedSamplePage>(`/tasks/projects/${p.id}/reports`, { query: { status, page, pageSize: PAGE_SIZE } }),
    // Link xem file chỉ sống vài phút: lấy lại khi quay về tab.
    staleTime: 60 * 1000,
  });

  const resolve = async (r: ReportedSample, action: "dismiss" | "exclude") => {
    await post(`/tasks/projects/${p.id}/samples/${r.sampleId}/reports/resolve`, { action });
    await qc.invalidateQueries({ queryKey: ["reports", p.id] });
    if (action === "exclude") {
      // Câu bị loại khỏi chấm và khỏi file kết quả: các danh sách câu / tiến độ phải đọc lại.
      void qc.invalidateQueries({ queryKey: ["samples", p.id] });
      void qc.invalidateQueries({ queryKey: ["progress", p.id] });
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle>Câu hỏi bị báo lỗi</CardTitle>
          <CardDescription>
            Người làm báo câu hỏng hoặc khó hiểu. Chỉ bạn quyết định: “Không sao” giữ câu lại, “Loại câu” bỏ câu khỏi việc chấm và khỏi file kết quả.
          </CardDescription>
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["open", "dismissed", "excluded", "all"].map((s) => (
              <SelectItem key={s} value={s}>
                {s === "all" ? "Tất cả" : genericStatus(s)[0]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="space-y-3">
        <QueryState query={q} empty={(d) => d.items.length === 0}>
          {(d) => (
            <>
              <p className="text-sm text-muted-foreground">
                {d.totalReports} lượt báo trên {d.total} câu
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-44">Câu</TableHead>
                    <TableHead>Lý do</TableHead>
                    <TableHead>Số lượt báo</TableHead>
                    <TableHead>Báo gần nhất</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.items.map((r) => (
                    <TableRow key={r.sampleId}>
                      <TableCell className="w-44 align-top">
                        <div className="space-y-1">
                          <SampleThumb s={asSample(r)} />
                          <p className="truncate text-xs text-muted-foreground" title={r.sampleName}>
                            {r.sampleName}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="align-top whitespace-normal">{reasonsText(r)}</TableCell>
                      <TableCell className="align-top">{r.reportCount}</TableCell>
                      <TableCell className="align-top">{formatDateTime(r.lastReportedAt)}</TableCell>
                      <TableCell className="align-top">
                        <StatusBadge entry={genericStatus(r.status)} />
                      </TableCell>
                      <TableCell className="text-right align-top">
                        {r.status === "open" && (
                          <div className="flex justify-end gap-1">
                            <ActionDialog
                              trigger={
                                <Button size="xs" variant="outline">
                                  Không sao
                                </Button>
                              }
                              title="Giữ câu này lại?"
                              description="Câu vẫn được dùng như cũ và các lượt báo của nó được đóng."
                              confirmLabel="Không sao"
                              successMessage="Đã giữ câu lại"
                              onConfirm={() => resolve(r, "dismiss")}
                            />
                            <ActionDialog
                              trigger={
                                <Button size="xs" variant="destructive">
                                  Loại câu
                                </Button>
                              }
                              title="Loại câu này?"
                              description="Câu bị bỏ khỏi việc chấm và khỏi file kết quả, không đưa vào bài mới. Các lượt báo của câu được đóng."
                              confirmLabel="Loại câu"
                              destructive
                              successMessage="Đã loại câu"
                              onConfirm={() => resolve(r, "exclude")}
                            />
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager page={d.page} pageSize={d.pageSize} total={d.total} onChange={setPage} />
            </>
          )}
        </QueryState>
      </CardContent>
    </Card>
  );
}
