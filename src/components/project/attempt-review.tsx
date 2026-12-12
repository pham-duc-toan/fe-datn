"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ToneBadge } from "@/components/common/status-badge";
import { Workspace } from "@/components/labeling/workspace";
import { initialData } from "@/components/labeling/schema";
import { api } from "@/lib/api";
import { describeLabel } from "@/lib/describe";
import { cn } from "@/lib/utils";
import { useViewerCode } from "@/components/protect/khung-bao-ve";
import type { Attempt, AttemptQuestion, AttemptReview, ReviewResult } from "@/lib/types";

type Tone = "success" | "danger" | "warning" | "muted";

/** Kết quả một câu khi xem lại bài: câu kiểm tra (đúng / sai) hoặc câu thường (giống / khác đa số…). */
type Verdict = { label: string; tone: Tone; note: string };

const RESULT: Record<ReviewResult, Verdict> = {
  match: { label: "Giống đa số", tone: "success", note: "Câu trả lời trùng kết quả gộp của những người cùng làm câu này." },
  mismatch: { label: "Khác đa số", tone: "danger", note: "Câu trả lời khác kết quả gộp của những người cùng làm câu này." },
  skipped: { label: "Bỏ trống", tone: "warning", note: "Câu bỏ trống được tính là không giống đa số." },
  notCounted: {
    label: "Không tính",
    tone: "muted",
    note: "Câu này không có đa số rõ ràng (ý kiến chia đều, quá ít người trả lời) hoặc đã bị loại khỏi dự án — không tính cho ai.",
  },
};

const CELL: Record<Tone, string> = {
  success: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  danger: "border-red-300 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300",
  warning: "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  muted: "bg-muted text-muted-foreground",
};

function verdictOf(q: AttemptQuestion, review: Map<string, ReviewResult> | null): Verdict | null {
  if (q.goldCorrect === true)
    return { label: "Câu kiểm tra · đúng", tone: "success", note: "Câu kiểm tra có đáp án chuẩn do chủ dự án đặt. Đáp án chuẩn không được công bố." };
  if (q.goldCorrect === false)
    return {
      label: "Câu kiểm tra · sai",
      tone: "danger",
      note: q.answer
        ? "Câu kiểm tra có đáp án chuẩn do chủ dự án đặt, câu trả lời chưa khớp. Đáp án chuẩn không được công bố."
        : "Câu kiểm tra bỏ trống được tính là sai.",
    };
  const r = review?.get(q.sampleId);
  return r ? RESULT[r] : null;
}

/**
 * Kết quả từng câu (quality tính bằng việc nền). Đang tính → hỏi lại mỗi 3 giây. `enabled` = bài đã chấm.
 */
export function useAttemptReview(projectId: string | undefined, attemptId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["attempt-review", projectId, attemptId],
    queryFn: () => api<AttemptReview>(`/quality/projects/${projectId}/attempts/${attemptId}/review`),
    enabled: enabled && !!projectId,
    refetchInterval: (q) => (q.state.data?.state === "pending" ? 3000 : false),
  });
}

function ReviewNotice({ review, onRetry }: { review: AttemptReview | undefined; onRetry: () => void }) {
  if (!review || review.state === "ready" || review.state === "notGraded") return null;
  if (review.state === "pending")
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" /> Đang tính kết quả từng câu so với đa số… (tự cập nhật)
      </p>
    );
  if (review.state === "archived")
    return <p className="text-xs text-muted-foreground">Dự án đã lưu trữ — không còn kết quả giống / khác đa số của từng câu. Câu kiểm tra vẫn hiện đúng / sai.</p>;
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-destructive">
      Chưa tính được kết quả từng câu.
      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={onRetry}>
        <RotateCw className="size-3" /> Thử lại
      </Button>
    </p>
  );
}

/**
 * Xem lại một bài đã nộp: lưới câu tô màu theo kết quả, câu đang chọn (chỉ xem) và kết quả của câu đó —
 * labeler (trang bài làm) và admin (hồ sơ gian lận) dùng chung.
 */
export function AttemptReviewer({ attempt, graded, title, protect = false }: { attempt: Attempt; graded: boolean; title?: string; /** Trang của người làm: bọc mẫu trong khung bảo vệ (C24). Admin / người thuê không bật. */ protect?: boolean }) {
  const viewerCode = useViewerCode();
  const qc = useQueryClient();
  const [idx, setIdx] = useState(0);
  const rv = useAttemptReview(attempt.projectId, attempt.attemptId, graded && attempt.state === "submitted");
  const review = rv.data?.state === "ready" ? rv.data : null;
  const map = review ? new Map(review.questions.map((x) => [x.sampleId, x.result])) : null;
  const majority = review ? new Map(review.questions.map((x) => [x.sampleId, x.majority])) : null;
  const q = attempt.questions[Math.min(idx, attempt.questions.length - 1)];
  const v = q ? verdictOf(q, map) : null;
  const gold = attempt.questions.filter((x) => x.goldCorrect !== null && x.goldCorrect !== undefined);

  return (
    <div className="min-w-0 space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            {title ?? "Câu trả lời"} ({attempt.answeredCount}/{attempt.questionCount})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {attempt.questions.map((x, i) => {
              const vx = verdictOf(x, map);
              return (
                <button
                  key={x.sampleId}
                  type="button"
                  title={vx ? vx.label : x.answer ? "Đã trả lời" : "Bỏ trống"}
                  onClick={() => setIdx(i)}
                  className={cn(
                    "relative flex size-8 items-center justify-center rounded-md border text-xs tabular-nums",
                    vx ? CELL[vx.tone] : x.answer ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40" : "text-muted-foreground",
                    i === idx && "ring-2 ring-primary",
                  )}
                >
                  {i + 1}
                  {x.goldCorrect !== null && x.goldCorrect !== undefined && (
                    <span className="absolute -top-1 -right-1 size-2 rounded-full bg-sky-500" aria-label="câu kiểm tra" />
                  )}
                </button>
              );
            })}
          </div>
          {(review || gold.length > 0) && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {review && (
                <>
                  <span><span className="font-medium text-emerald-700 dark:text-emerald-400">{review.counts.match}</span> giống đa số</span>
                  <span><span className="font-medium text-red-700 dark:text-red-400">{review.counts.mismatch}</span> khác đa số</span>
                  <span><span className="font-medium text-amber-700 dark:text-amber-400">{review.counts.skipped}</span> bỏ trống</span>
                  <span><span className="font-medium">{review.counts.notCounted}</span> không tính</span>
                </>
              )}
              {gold.length > 0 && (
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-sky-500" /> câu kiểm tra: đúng {gold.filter((x) => x.goldCorrect).length}/{gold.length}
                </span>
              )}
            </div>
          )}
          <ReviewNotice review={rv.data} onRetry={() => void qc.invalidateQueries({ queryKey: ["attempt-review", attempt.projectId, attempt.attemptId] })} />
        </CardContent>
      </Card>
      {q && (
        <>
          <div className="space-y-1.5 rounded-md border p-3 text-sm">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              Câu {idx + 1} {q.answer ? "" : "— bỏ trống"}
              {v && <ToneBadge tone={v.tone}>{v.label}</ToneBadge>}
            </p>
            {v && <p className="text-xs text-muted-foreground">{v.note}</p>}
            {q.answer && (
              <div className="text-xs">
                <span className="text-muted-foreground">Đã chọn: </span>
                {describeLabel(attempt.labelSchema, q.answer, q.content).map((d) => (
                  <span key={d.tool} className="mr-2">
                    <b>{d.title}</b> {d.text}
                  </span>
                ))}
              </div>
            )}
            {majority?.get(q.sampleId) && (
              <div className="text-xs">
                <span className="text-muted-foreground">Đa số: </span>
                {describeLabel(attempt.labelSchema, majority.get(q.sampleId)!, q.content).map((d) => (
                  <span key={d.tool} className="mr-2">
                    <b>{d.title}</b> {d.text}
                  </span>
                ))}
              </div>
            )}
          </div>
          <Workspace
            key={q.sampleId}
            schema={attempt.labelSchema}
            modality={q.modality}
            fileUrl={q.fileUrl}
            content={q.content}
            question={q.question}
            metadata={q.metadata}
            value={initialData(attempt.labelSchema, q.answer)}
            readOnly
            seed={q.sampleId}
            protect={protect ? { viewerCode, prefetchUrl: attempt.questions[idx + 1]?.fileUrl } : undefined}
          />
        </>
      )}
    </div>
  );
}
