"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CircleDashed, Flag, Pause, Play, Undo2, XOctagon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { KeyValue, StatCard } from "@/components/common/misc";
import { ActionDialog } from "@/components/common/action-dialog";
import { StatusBadge } from "@/components/common/status-badge";
import { api, ApiError, post } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatNumber, formatVnd } from "@/lib/format";
import { FINISH_REASON, phaseOf, projectStatus, toolKindsText } from "@/lib/labels";
import { FreeTextNotice, hasFreeText } from "./free-text-notice";
import type { AttemptSummary, Progress as ProgressT, Project, Readiness } from "@/lib/types";

const ESCROW_STATE: Record<string, string> = { active: "đang giữ", closing: "đang chờ trả nốt thưởng", closed: "đã đóng" };
import { can, readinessRefetch, useSetProject } from "./use-project";
import { DeleteProjectButton } from "./delete-project";

const CLOSE_REASON: Record<string, string> = {
  da_co_bai_nop: "Đã có bài nộp — không huỷ được nữa. Dùng “Kết thúc sớm” để chấm các bài đã nộp và hoàn phần suất thừa.",
};

function CloseCheck({ data }: { data: Record<string, unknown> }) {
  const c = data.closeCheck as { reasons: string[]; inProgressCount?: number; submittedCount?: number } | undefined;
  if (!c) return null;
  return (
    <ul className="mt-1 list-disc pl-5 text-sm">
      {c.reasons.map((r) => (
        <li key={r}>
          {CLOSE_REASON[r] ?? r}
          {r === "da_co_bai_nop" && c.submittedCount ? ` (${c.submittedCount} bài)` : ""}
        </li>
      ))}
    </ul>
  );
}

export function OverviewTab({ project: p, onTab }: { project: Project; onTab: (t: string) => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const setProject = useSetProject(p.id);
  const published = !["draft", "pendingEscrow"].includes(p.status) || p.publishedAt;
  // Nút điều khiển chỉ đọc cờ dịch vụ trả (khối `can`), không tự suy từ trạng thái.
  const c = {
    pause: can(p, "pause"),
    resume: can(p, "resume"),
    finishEarly: can(p, "finishEarly"),
    cancel: can(p, "cancel"),
    withdraw: can(p, "withdrawSubmission"),
    delete: can(p, "delete"),
  };
  // Huỷ được sau một bước (tạm dừng trước / đã có bài nộp → kết thúc sớm): hiện hướng dẫn thay cho nút.
  const cancelHint = !c.cancel.allowed && (c.cancel.code === "can_tam_dung_truoc" || c.cancel.code === "da_co_bai_nop");
  // Nháp: dùng "Xoá dự án" ở dưới, không hiện khối điều khiển.
  const showControls = p.status !== "draft" && (c.pause.allowed || c.resume.allowed || c.finishEarly.allowed || c.cancel.allowed || c.withdraw.allowed || cancelHint);
  const readiness = useQuery({
    queryKey: ["readiness", p.id],
    queryFn: () => api<Readiness>(`/projects/${p.id}/readiness`),
    enabled: p.status === "draft",
    // Còn file đang xử lý (nạp mẫu): tự cập nhật tới khi xong.
    refetchInterval: readinessRefetch,
  });
  const [bayGio] = useState(() => Date.now());
  const progress = useQuery({ queryKey: ["progress", p.id], queryFn: () => api<ProgressT>(`/tasks/projects/${p.id}/progress`), enabled: Boolean(published), refetchInterval: 20000 });
  // Bài đạt — có ngay khi chấm xong, trước khi dự án chốt.
  const attempts = useQuery({
    queryKey: ["project-attempts", p.id],
    queryFn: () => api<AttemptSummary[]>(`/tasks/projects/${p.id}/attempts`),
    enabled: Boolean(published) && ["grading", "completed"].includes(p.status),
  });
  const soDat = (attempts.data ?? []).filter((a) => a.passed === true).length;
  const cost = useQuery({ queryKey: ["cost", p.id], queryFn: () => api<Record<string, number | string>>(`/ledger/projects/${p.id}/cost`), enabled: Boolean(published), retry: false });
  const dist = useQuery({
    queryKey: ["distribution", p.id],
    queryFn: () => api<{ imbalanceWarnings: { code: string; tool: string; label: string; percent: number; count: number; total: number }[]; thresholdPercent: number }>(`/annotations/projects/${p.id}/distribution`),
    enabled: Boolean(published),
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [closeErr, setCloseErr] = useState<ApiError | null>(null);

  async function act(path: string, label: string, body?: unknown) {
    setBusy(path);
    setCloseErr(null);
    try {
      const r = await post<Project>(`/projects/${p.id}/${path}`, body);
      setProject(r);
      toast.success(label);
      void qc.invalidateQueries({ queryKey: ["progress", p.id] });
    } catch (e) {
      if (e instanceof ApiError && e.code === "chua_the_dong") setCloseErr(e);
      else toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const pr = progress.data;
  // Không giới hạn người làm (kiến trúc 3.38): thanh tiến độ là thời gian đã trôi từ lúc chạy tới hạn chót.
  // Lấy giờ một lần lúc mở tab (render phải thuần); tiến độ làm mới theo lượt tải lại dữ liệu là đủ.
  const batDau = p.publishedAt ? new Date(p.publishedAt).getTime() : NaN;
  const hetHan = pr?.deadline ? new Date(pr.deadline).getTime() : NaN;
  const done =
    pr && pr.phase !== "open" ? 100 : Number.isFinite(batDau) && Number.isFinite(hetHan) && hetHan > batDau ? Math.min(100, Math.max(0, Math.round(((bayGio - batDau) / (hetHan - batDau)) * 100))) : 0;
  const r = readiness.data;

  return (
    <div className="space-y-6">
      {p.status === "cancelled" && p.statusReason && (
        <Alert>
          <AlertTriangle />
          <AlertTitle>Dự án đã huỷ</AlertTitle>
          <AlertDescription>Lý do: {p.statusReason}</AlertDescription>
        </Alert>
      )}
      {p.status === "pendingApproval" && (
        <Alert>
          <CircleDashed />
          <AlertTitle>Đã giữ ký quỹ, chờ admin duyệt</AlertTitle>
          <AlertDescription>Quá thời hạn duyệt không ai xử lý thì dự án tự về Nháp và hoàn tiền ký quỹ. Muốn sửa lại thì bấm “Huỷ gửi duyệt”.</AlertDescription>
        </Alert>
      )}

      {p.status === "draft" && r && (
        <Card>
          <CardHeader>
            <CardTitle>Chi phí dự kiến</CardTitle>
            <CardDescription>Danh sách cần làm trước khi đăng ghim ở đầu trang. Đăng sẽ khoá tiền ký quỹ dưới đây từ ví.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <KeyValue
              items={[
                ["Số câu một bài", `${formatNumber(r.questionCount)} câu thật + ${formatNumber(r.qualityGoldCount)} câu kiểm tra`],
                ["Câu vàng cho bài test", formatNumber(r.entranceGoldCount)],
                ["Thưởng / suất", `${formatVnd(p.rewardVnd)} × ${p.slots} suất`],
                ["Phí nền tảng", `${r.platformFeePercent}% (${formatVnd(r.platformFeePerPassVnd)} / bài đạt)`],
                ["Cổng link", p.allowLinkGateway ? `${formatVnd(p.gateUnitPriceVnd)} / nhãn khách, ngân sách ${formatVnd(p.gateBudgetVnd)}` : "Không bật"],
                ["Ký quỹ khi đăng", <b key="e">{formatVnd(r.estimatedCostVnd)}</b>],
              ]}
            />
            <Button variant="outline" onClick={() => onTab("cau-hinh")}>
              Mở cấu hình
            </Button>
          </CardContent>
        </Card>
      )}

      {published && (
        <>
          {hasFreeText(p.toolKinds) && !pr?.gradedAt && <FreeTextNotice audience={pr?.phase === "finished" ? "pending" : "business"} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Bài đã nộp" value={pr?.submitted ?? "—"} hint={pr ? `${pr.slots} suất thưởng · không giới hạn người làm` : undefined} />
            <StatCard label="Đang làm" value={pr?.inProgress ?? "—"} hint={pr ? `${pr.expired} hết giờ · ${pr.cancelled} bỏ${(pr.voidedByOwner ?? 0) > 0 ? ` · ${pr.voidedByOwner} bị huỷ do chặn` : ""}` : undefined} />
            <StatCard
              label="Giai đoạn"
              value={pr ? <StatusBadge entry={phaseOf(pr.phase, hasFreeText(p.toolKinds))} /> : "—"}
              hint={pr?.finishReason ? `đóng thu bài vì ${FINISH_REASON[pr.finishReason] ?? pr.finishReason}` : pr?.estimatedCompletionAt ? `đóng thu bài lúc hạn chót ${formatDateTime(pr.estimatedCompletionAt)}` : undefined}
            />
            <StatCard
              label="Bài đạt"
              value={pr?.passedCount ?? (pr?.gradedAt ? (attempts.data ? `${soDat}/${pr.submitted}` : "…") : "Chưa chấm")}
              hint={pr?.settledAt ? `chốt ${formatDateTime(pr.settledAt)}` : undefined}
            />
          </div>
          {pr && (
            <div className="space-y-1">
              <Progress value={done} />
              <p className="text-xs text-muted-foreground">{pr.phase === "open" ? `${done}% thời gian thu bài đã trôi qua` : "Đã đóng thu bài"}</p>
            </div>
          )}
          {pr?.frozenAt && <p className="text-xs text-muted-foreground">Số liệu chốt ngày {formatDateTime(pr.frozenAt)}.</p>}
          {(dist.data?.imbalanceWarnings ?? []).map((w, i) => (
            <Alert key={i}>
              <AlertTriangle />
              <AlertDescription>
                {w.code === "lop_ap_dao"
                  ? `Lớp “${w.label}” (công cụ ${w.tool}) chiếm ${w.percent}% (${w.count}/${w.total}) — kiểm tra dữ liệu hoặc hướng dẫn.`
                  : `Lớp “${w.label}” (công cụ ${w.tool}) chưa ai chọn.`}
              </AlertDescription>
            </Alert>
          ))}
          {cost.data && (
            <Card>
              <CardHeader>
                <CardTitle>Chi phí (sổ cái)</CardTitle>
                <CardDescription>Ký quỹ: {ESCROW_STATE[String(cost.data.escrowState)] ?? String(cost.data.escrowState)}</CardDescription>
              </CardHeader>
              <CardContent>
                <KeyValue
                  items={[
                    ["Đã ký quỹ", formatVnd(cost.data.reservedVnd as number)],
                    ["Còn trong ký quỹ", formatVnd(cost.data.balanceVnd as number)],
                    ["Đã trả thưởng", `${formatVnd(cost.data.spentRewardsVnd as number)} (${cost.data.paidAttempts}/${cost.data.slots} suất, gồm phí)`],
                    ["Thưởng / suất", formatVnd(cost.data.rewardPerAttemptVnd as number)],
                    ["Đã chi cổng link", formatVnd(cost.data.spentGateVnd as number)],
                    ["Đã hoàn về ví", formatVnd(cost.data.returnedVnd as number)],
                  ]}
                />
              </CardContent>
            </Card>
          )}
        </>
      )}

      {p.status === "grading" && (
        <Alert>
          <CircleDashed />
          <AlertTitle>Đang chấm bài</AlertTitle>
          <AlertDescription>
            Bài đạt được trả thưởng ngay khi chấm xong. Chấm xong là dự án hoàn thành luôn, kết quả chấm là kết quả cuối cùng; phần ký quỹ của các suất không có bài đạt
            hoàn về ví ngay lúc đó.
          </AlertDescription>
        </Alert>
      )}

      {showControls && (
        <Card>
          <CardHeader>
            <CardTitle>Điều khiển dự án</CardTitle>
            <CardDescription>
              {c.withdraw.allowed
                ? "Muốn sửa lại trong lúc chờ duyệt thì huỷ gửi duyệt: dự án về Nháp, tiền ký quỹ hoàn về ví, sửa xong gửi duyệt lại."
                : "Dự án tự đóng thu bài khi tới hạn chót. Kết thúc sớm: chấm ngay các bài đã nộp, huỷ bài đang làm dở, hoàn phần suất thừa ngay sau khi chấm xong."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {closeErr && (
              <Alert variant="destructive">
                <AlertTitle>Chưa thực hiện được</AlertTitle>
                <AlertDescription>
                  <CloseCheck data={closeErr.data} />
                </AlertDescription>
              </Alert>
            )}
            {p.finishRequestedAt && <p className="text-sm text-muted-foreground">Đã yêu cầu kết thúc lúc {formatDateTime(p.finishRequestedAt)} — hệ thống đang đóng thu bài.</p>}
            {!c.resume.allowed && p.status === "paused" && c.resume.reason && <p className="text-sm text-muted-foreground">{c.resume.reason}</p>}
            {cancelHint && <p className="text-sm text-muted-foreground">Huỷ dự án: {c.cancel.reason}</p>}
            <div className="flex flex-wrap gap-2">
              {c.withdraw.allowed && (
                <ActionDialog
                  trigger={
                    <Button variant="outline" disabled={Boolean(busy)}>
                      <Undo2 /> Huỷ gửi duyệt
                    </Button>
                  }
                  title="Huỷ gửi duyệt?"
                  description="Dự án về Nháp để bạn sửa, tiền ký quỹ hoàn về ví ngay. Sửa xong bạn gửi duyệt lại (ký quỹ lại)."
                  confirmLabel="Huỷ gửi duyệt"
                  onConfirm={async () => {
                    try {
                      setProject(await post<Project>(`/projects/${p.id}/withdraw-submission`));
                      toast.success("Đã huỷ gửi duyệt — dự án về Nháp, tiền ký quỹ đã hoàn về ví");
                      void qc.invalidateQueries({ queryKey: ["balance"] });
                      void qc.invalidateQueries({ queryKey: ["projects"] });
                    } catch (e) {
                      // 409: admin vừa duyệt cùng lúc — tải lại để thấy trạng thái thật.
                      if (e instanceof ApiError && e.status === 409) void qc.invalidateQueries({ queryKey: ["project", p.id] });
                      throw e;
                    }
                  }}
                />
              )}
              {c.pause.allowed && (
                <Button variant="outline" onClick={() => void act("pause", "Đã tạm dừng")} disabled={Boolean(busy)}>
                  <Pause /> Tạm dừng
                </Button>
              )}
              {c.resume.allowed && (
                <Button variant="outline" onClick={() => void act("resume", "Đã chạy tiếp")} disabled={Boolean(busy)}>
                  <Play /> Chạy tiếp
                </Button>
              )}
              {c.finishEarly.allowed && (
                <ActionDialog
                  trigger={
                    <Button disabled={Boolean(busy)}>
                      <Flag /> Kết thúc sớm
                    </Button>
                  }
                  title="Kết thúc sớm dự án?"
                  description={`Đóng thu bài ngay: ${pr ? `${pr.submitted} bài đã nộp được chấm, ${pr.inProgress} bài đang làm dở bị huỷ` : "các bài đã nộp được chấm, bài đang làm dở bị huỷ"}. Không mở lại được.`}
                  confirmLabel="Kết thúc sớm"
                  onConfirm={() => act("finish", "Đã yêu cầu kết thúc — đang chấm")}
                />
              )}
              {c.cancel.allowed && (
              <ActionDialog
                trigger={<Button variant="destructive"><XOctagon /> Huỷ dự án</Button>}
                title="Huỷ dự án?"
                description="Đóng hẳn dự án, không mở lại được. Phần ký quỹ còn lại (nếu có) về ví của bạn."
                destructive
                fields={[{ name: "reason", label: "Lý do", type: "textarea", required: true }]}
                confirmLabel="Huỷ dự án"
                onConfirm={async (v) => {
                  try {
                    setProject(await post<Project>(`/projects/${p.id}/cancel`, { reason: v.reason }));
                    toast.success("Đã huỷ dự án");
                  } catch (e) {
                    if (e instanceof ApiError && e.code === "chua_the_dong") {
                      setCloseErr(e);
                      return;
                    }
                    throw e;
                  }
                }}
              />
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Thông tin</CardTitle>
        </CardHeader>
        <CardContent>
          <KeyValue
            items={[
              ["Trạng thái", <StatusBadge key="s" entry={projectStatus(p.status)} />],
              ["Được duyệt lúc", formatDateTime(p.publishedAt)],
              ["Thưởng / suất", formatVnd(p.rewardVnd)],
              ["Số suất", String(p.slots)],
              ["Số câu", `${p.questionCount} câu`],
              ["Dạng gán nhãn", toolKindsText(p.toolKinds) || "—"],
              ["Hạn chót", formatDateTime(p.deadline)],
              ["Tạo lúc", formatDateTime(p.createdAt)],
              ["Cập nhật", formatDateTime(p.updatedAt)],
            ]}
          />
        </CardContent>
      </Card>
      {p.isOwner && c.delete.allowed && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle>Xoá dự án</CardTitle>
            <CardDescription>
              {p.status === "draft"
                ? "Dự án chưa đăng: xoá hẳn được, kèm toàn bộ dữ liệu đã nạp."
                : "Dự án đã kết thúc: xoá khỏi danh sách dự án của bạn. Hãy tải kết quả về trước nếu còn cần."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DeleteProjectButton
              id={p.id}
              name={p.name}
              status={p.status}
              onDeleted={() => {
                void qc.invalidateQueries({ queryKey: ["projects"] });
                router.push("/du-an");
              }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
