"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, PlayCircle, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { KeyValue } from "@/components/common/misc";
import { StatusBadge, ToneBadge } from "@/components/common/status-badge";
import { ErrorState, Loading } from "@/components/common/states";
import { AttemptReviewer } from "@/components/project/attempt-review";
import { useProject } from "@/components/project/use-project";
import { FreeTextNotice, hasFreeText, schemaToolKinds } from "@/components/project/free-text-notice";
import { api } from "@/lib/api";
import { formatDateTime, formatVnd } from "@/lib/format";
import { attemptState } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Attempt, AttemptSummary } from "@/lib/types";

function ResultCard({ s, freeText }: { s: AttemptSummary; freeText: boolean }) {
  if (s.state === "inProgress")
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PlayCircle className="size-5 text-primary" /> Bài đang làm
          </CardTitle>
          <CardDescription>
            Đã trả lời {s.answeredCount}/{s.questionCount} câu · nộp trước {formatDateTime(s.expiresAt)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href={`/lam-viec/${s.projectId}`}>Tiếp tục làm bài</Link>
          </Button>
        </CardContent>
      </Card>
    );
  if (s.passed === null)
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="size-5 text-muted-foreground" /> Chờ chấm
          </CardTitle>
          <CardDescription>
            Bài được chấm một lần khi dự án đóng thu bài (hết hạn chót hoặc chủ dự án kết thúc sớm). Tiền thưởng trao cho các bài đạt giống đa số nhất, mỗi suất một bài. Bạn sẽ nhận thông báo kết quả.
          </CardDescription>
        </CardHeader>
        {freeText && (
          <CardContent>
            <FreeTextNotice audience="labeler" />
          </CardContent>
        )}
      </Card>
    );
  const dat = s.passed;
  // Đạt nhưng các suất thưởng đã trao cho bài nộp trước (bản cũ không có rewarded → coi như được thưởng).
  // Chưa đạt mà rewarded = true: dự án lấp suất còn trống bằng bài giống đa số nhất.
  const lapSuat = !dat && s.rewarded === true;
  const thuong = (dat && s.rewarded !== false) || lapSuat;
  return (
    <Card className={cn(dat || lapSuat ? "border-emerald-300" : "border-destructive/40")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {dat || lapSuat ? <CheckCircle2 className="size-5 text-emerald-600" /> : <XCircle className="size-5 text-destructive" />}
          {dat ? "Bài đạt" : lapSuat ? "Được thưởng" : "Bài chưa đạt"}
          {lapSuat && <ToneBadge tone="info">lấp suất còn trống</ToneBadge>}
          {dat && !thuong && <ToneBadge tone="warning">chưa lọt suất thưởng</ToneBadge>}
        </CardTitle>
        <CardDescription>
          {lapSuat
            ? `Bài chưa tới ngưỡng đạt, nhưng dự án còn suất trống và bài của bạn nằm trong nhóm giống đa số nhất — đã nhận thưởng ${formatVnd(s.rewardVnd)} vào ví.`
            : thuong
            ? `Đã nhận thưởng ${formatVnd(s.rewardVnd)} vào ví.`
            : dat
              ? "Bài đạt nhưng các suất thưởng đã được trao cho những bài đạt giống đa số hơn. Kết quả vẫn được tính vào uy tín của bạn."
              : "Không nhận thưởng. Kết quả chấm là kết quả cuối cùng."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <KeyValue
          className="sm:grid-cols-1"
          items={[
            ["Giống đa số", s.agreementPercent === null ? "—" : `${s.agreementPercent}% (${s.matchedCount}/${s.comparableCount} câu so được) · cần ≥ ${s.passThresholdPercent}%`],
            ["Câu kiểm tra", s.goldTotal ? `đúng ${s.goldCorrect}/${s.goldTotal}` : "dự án không có câu kiểm tra"],
            ["Đã trả lời", `${s.answeredCount}/${s.questionCount} câu`],
            ["Chấm lúc", formatDateTime(s.gradedAt)],
          ]}
        />
      </CardContent>
    </Card>
  );
}

export default function AttemptPage() {
  const { id } = useParams<{ id: string }>();
  const mine = useQuery({ queryKey: ["my-attempts"], queryFn: () => api<AttemptSummary[]>("/tasks/me/attempts") });
  const detail = useQuery({ queryKey: ["attempt", id], queryFn: () => api<Attempt>(`/tasks/attempts/${id}`) });
  const s = (mine.data ?? []).find((x) => x.attemptId === id) ?? null;
  const project = useProject(s?.projectId ?? detail.data?.projectId ?? "");

  if (mine.isPending || detail.isPending) return <Loading />;
  if (detail.error) return <ErrorState error={detail.error} />;
  const a = detail.data!;

  return (
    <>
      <PageHeader
        back={{ href: "/viec-cua-toi", label: "Bài làm của tôi" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {project.data?.name ?? "Bài làm"} <StatusBadge entry={attemptState(a.state)} />
          </span>
        }
        description={`Bắt đầu ${formatDateTime(a.startedAt)}${a.submittedAt ? ` · nộp ${formatDateTime(a.submittedAt)}` : ""}`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <AttemptReviewer attempt={a} graded={!!s?.gradedAt} title="Câu trả lời của bạn" protect />
        <div className="space-y-4">
          {s ? <ResultCard s={s} freeText={hasFreeText(schemaToolKinds(a.labelSchema))} /> : <Loading />}
        </div>
      </div>
    </>
  );
}
