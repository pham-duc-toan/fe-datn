"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, Rocket, XOctagon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/status-badge";
import { api, ApiError, post } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber, formatVnd } from "@/lib/format";
import { verifyStatus, READINESS_LABEL, READINESS_WARNING } from "@/lib/labels";
import type { IdentityVerification, Project, Readiness } from "@/lib/types";
import { isProcessingData, readinessRefetch, useSetProject } from "./use-project";

/**
 * Checklist publish — ghim ở đầu trang dự án (bên phải khối tên dự án) khi dự án còn nháp, để thấy còn thiếu gì
 * trong lúc sửa ở bất kỳ tab nào. Đủ hết mục mới bấm Publish được; publish khoá tiền ký quỹ từ ví.
 */
export function PublishChecklist({ project: p }: { project: Project }) {
  const qc = useQueryClient();
  const setProject = useSetProject(p.id);
  const readiness = useQuery({
    queryKey: ["readiness", p.id],
    queryFn: () => api<Readiness>(`/projects/${p.id}/readiness`),
    // Còn file đang xử lý (nạp mẫu, chuẩn bị video): tự cập nhật checklist tới khi xong.
    refetchInterval: readinessRefetch,
  });
  // Publish cần xác minh danh tính (ảnh CCCD đã được admin duyệt) — kiến trúc 3.50.
  const idv = useQuery({ queryKey: ["identity"], queryFn: () => api<IdentityVerification>("/me/identity-verification") });
  const [busy, setBusy] = useState(false);
  const r = readiness.data;
  const idOk = !idv.data || idv.data.status === "verified";
  const processing = isProcessingData(r);

  // File vừa xử lý xong (audio / video / ảnh) → báo ngay để người dùng biết có thể publish.
  const wasProcessing = useRef(false);
  useEffect(() => {
    if (!r) return;
    if (wasProcessing.current && !processing) {
      if (r.ready) toast.success("Dữ liệu đã xử lý xong — dự án đủ điều kiện publish.");
      else toast.info("Dữ liệu đã xử lý xong. Còn mục cần hoàn thiện trong checklist.");
    }
    wasProcessing.current = processing;
  }, [r, processing]);

  async function publish() {
    setBusy(true);
    try {
      setProject(await post<Project>(`/projects/${p.id}/publish`));
      toast.success("Đã gửi publish — đang ký quỹ");
      pollAfterPublish();
      void qc.invalidateQueries({ queryKey: ["progress", p.id] });
    } catch (e) {
      toast.error(errorMessage(e));
      if (e instanceof ApiError && (e.code === "chua_xac_minh_danh_tinh" || e.code === "chua_xac_thuc_email")) {
        toast.info("Nếu bạn vừa được duyệt / vừa xác thực, hãy tải lại trang để làm mới phiên rồi publish lại.");
      }
    } finally {
      setBusy(false);
    }
  }

  // pendingEscrow thường vài giây; hỏi lại tới khi khác (mục 4.8).
  function pollAfterPublish() {
    let n = 0;
    const tick = async () => {
      n++;
      const x = await api<Project>(`/projects/${p.id}`);
      setProject(x);
      if (x.status === "pendingEscrow" && n < 20) setTimeout(tick, 1500);
      else if (x.status === "draft" && x.statusReason) toast.error(x.statusReason);
    };
    setTimeout(tick, 1200);
  }

  const missing = r?.missing.length ?? 0;
  return (
    <div data-tour="cfg-checklist" className="flex h-full flex-col gap-2 rounded-lg border bg-card p-3 text-sm shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">Checklist publish</span>
        {r && (missing === 0 && idOk ? (
          <span className="flex items-center gap-1 text-xs text-emerald-700">
            <CheckCircle2 className="size-3.5" /> Đủ điều kiện
          </span>
        ) : (
          <span className="text-xs text-destructive">Còn thiếu {missing + (idOk ? 0 : 1)} mục</span>
        ))}
        {processing && (
          <span className="flex items-center gap-1 text-xs text-sky-700">
            <Loader2 className="size-3.5 animate-spin" /> Đang xử lý file…
          </span>
        )}
      </div>
      <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
        {!idOk && idv.data && (
          <p className="flex items-center gap-1.5">
            <XOctagon className="size-3.5 shrink-0 text-amber-600" /> Xác minh danh tính: <StatusBadge entry={verifyStatus(idv.data.status)} />
            <Link href="/tai-khoan/xac-minh" className="text-primary underline">
              Gửi ảnh CCCD
            </Link>
          </p>
        )}
        {r?.missing.map((m) => (
          <p key={m} className="flex items-start gap-1.5">
            {m === "du_lieu_dang_xu_ly" || m === "video_dang_chuan_bi" ? (
              <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin text-sky-600" />
            ) : (
              <XOctagon className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            )}
            <span>
              {READINESS_LABEL[m] ?? m}
              {m === "video_dang_chuan_bi" && <span className="text-muted-foreground"> ({formatNumber(r.videoPreparingCount)} video)</span>}
            </span>
          </p>
        ))}
        {r?.warnings.map((w) => (
          <p key={w} className="flex items-start gap-1.5 text-amber-700">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {READINESS_WARNING[w] ?? w}
          </p>
        ))}
        {!r && <p className="text-muted-foreground">Đang kiểm tra…</p>}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-2">
        <span className="text-xs text-muted-foreground">
          Ký quỹ khi publish: <b className="text-foreground">{r ? formatVnd(r.estimatedCostVnd) : "…"}</b>
        </span>
        <Button size="sm" onClick={() => void publish()} disabled={busy || !r?.ready || !idOk}>
          {busy ? <Loader2 className="animate-spin" /> : <Rocket />} Publish dự án
        </Button>
      </div>
    </div>
  );
}
