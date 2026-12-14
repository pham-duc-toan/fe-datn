"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, CircleHelp, Clock, CloudDownload, FileArchive, FileUp, Loader2, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageThumb, ImageViewer } from "@/components/common/image-viewer";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field } from "@/components/common/misc";
import { StatusBadge } from "@/components/common/status-badge";
import { Pager } from "@/components/common/pager";
import { QueryState } from "@/components/common/states";
import { ActionDialog } from "@/components/common/action-dialog";
import { api, del, post, put, uploadToSignedUrl } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatBytes } from "@/lib/format";
import { ingestState, MODALITY_LABEL, type Tone } from "@/lib/labels";
import type { IngestResult, IngestStatus, Paged, Project, Sample, ZipImport } from "@/lib/types";
import { useUrlPage } from "@/lib/use-url-state";
import { ManualRows } from "./manual-rows";
import { can } from "./use-project";

const ACCEPT: Record<string, string> = {
  image: ".jpg,.jpeg,.png,.webp",
  audio: ".wav,.mp3,.m4a,.ogg,.flac,.aac",
  video: ".mp4,.mov,.webm,.mkv",
};

/** "question" (tuỳ chọn, mọi loại) = ngữ cảnh / câu hỏi riêng của mẫu, hiện ở đầu câu (câu hỏi của công cụ đặt ở tab Cấu hình). */
const ROW_HINT: Record<string, string> = {
  text: '{"text": "Nội dung văn bản", "question": "Ngữ cảnh riêng (tuỳ chọn)", "name": "tuỳ chọn"}',
  pair: '{"a": "Câu trả lời A", "b": "Câu trả lời B", "question": "Câu hỏi gốc (tuỳ chọn)"}',
  list: '{"items": ["mục 1", "mục 2", "mục 3"], "question": "Ngữ cảnh riêng (tuỳ chọn)"}',
};

/** Số mẫu mỗi lần đăng ký / mỗi lần gửi dòng JSON (khớp dataset.manifest_inline_max_rows mặc định 1.000, file tối đa 100/lần xin link). */
const FILES_PER_BATCH = 100;
const ROWS_PER_REQUEST = 1000;
const PARALLEL_UPLOADS = 3;

/**
 * Các chặng của MỘT file, theo đúng thứ tự người dùng thấy:
 *   uploading (đẩy lên kho, có %) → registering (đang đăng ký) → queued (đã upload, xếp hàng chờ xử lý)
 *   → processing (đang xử lý file: tải / đọc / đo thông tin) → done (đã xử lý)
 * hoặc failed ở bất kỳ chặng nào (kèm lý do).
 */
type Stage = "uploading" | "registering" | "queued" | "processing" | "done" | "failed";

type Row = {
  uid: string;
  name: string;
  size: number | null;
  stage: Stage;
  /** 0..1 — chỉ có nghĩa ở chặng uploading. */
  progress: number;
  /** Mã mẫu trên server sau khi đăng ký — để theo dõi tiếp bằng GET samples?ids=. */
  sampleId?: string;
  note?: string;
  /** Nạp từ nguồn ngoài: chặng "xếp hàng" là chờ tải về chứ không phải chờ sau upload. */
  external?: boolean;
  /** File ZIP ảnh đã đăng ký: theo dõi phiếu giải nén qua GET samples/status (zipImports). */
  zipId?: string;
};

const STAGE_TONE: Record<Stage, Tone> = {
  uploading: "info",
  registering: "info",
  queued: "warning",
  processing: "info",
  done: "success",
  failed: "danger",
};

function stageLabel(r: Row): string {
  switch (r.stage) {
    case "uploading":
      return `Đang upload ${Math.round(r.progress * 100)}%`;
    case "registering":
      return "Đã upload — đang đăng ký";
    case "queued":
      return r.zipId ? "Đã upload — chờ giải nén" : r.external ? "Chờ tải về và xử lý" : "Đã upload — chờ xử lý";
    case "processing":
      return r.zipId ? "Đang giải nén" : "Đang xử lý file";
    case "done":
      return "Đã xử lý";
    case "failed":
      return "Lỗi";
  }
}

const isPending = (r: Row) => r.sampleId !== undefined && (r.stage === "queued" || r.stage === "processing");

function stageFromSample(s: Sample): { stage: Stage; note?: string } {
  if (s.ingestState === "failed") return { stage: "failed", note: s.ingestError ?? "Không xử lý được file." };
  if (s.ingestState === "queued") return { stage: "queued" };
  if (s.ingestState === "processing") return { stage: "processing" };
  return { stage: "done" };
}

/** Phiếu giải nén ZIP (server) → chặng hiển thị. */
function stageFromZip(z: ZipImport): { stage: Stage; note?: string } {
  if (z.status === "failed") return { stage: "failed", note: z.error ?? "Không giải nén được file ZIP." };
  if (z.status === "queued") return { stage: "queued" };
  if (z.status === "processing") return { stage: "processing", note: z.processed > 0 ? `Đã đọc ${z.processed} file trong ZIP…` : "Đang tải ZIP và kiểm tra từng ảnh…" };
  return { stage: "done", note: `${z.ready} ảnh hợp lệ${z.skipped > 0 ? `, bỏ qua ${z.skipped} (sai định dạng hoặc trùng nội dung)` : ""}.` };
}

const zipPending = (z: ZipImport) => z.status === "queued" || z.status === "processing";

function reasonFor(errors: string[], index: number): string {
  return errors.find((e) => e.startsWith(`dòng ${index + 1}:`))?.replace(/^dòng \d+:\s*/, "") ?? "Bị bỏ qua (sai định dạng hoặc đã nạp trước đó).";
}

/** Chạy các việc với tối đa `limit` việc cùng lúc. */
async function runPool(jobs: (() => Promise<void>)[], limit: number) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, jobs.length) }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      await job();
    }
  });
  await Promise.all(workers);
}

export function SampleThumb({ s }: { s: Sample }) {
  if (s.modality === "image" && s.fileUrl)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={s.fileUrl} alt={s.originalName} className="h-28 w-full rounded object-cover" />;
  if (s.modality === "audio" && s.fileUrl) return <audio src={s.fileUrl} controls className="w-full" preload="none" />;
  if (s.modality === "video" && s.fileUrl) return <video src={s.fileUrl} controls className="h-28 w-full rounded bg-black" preload="none" />;
  const c = s.content;
  const text = c?.text ?? (c?.a !== undefined ? `A: ${c.a}\nB: ${c.b}` : c?.items ? c.items.map((x, i) => `${i + 1}. ${x}`).join("\n") : "");
  return <p className="line-clamp-5 h-28 overflow-hidden rounded bg-muted p-2 text-xs whitespace-pre-wrap">{text}</p>;
}

function StageIcon({ stage }: { stage: Stage }) {
  if (stage === "done") return <CheckCircle2 className="size-4 text-emerald-600" />;
  if (stage === "failed") return <AlertCircle className="size-4 text-destructive" />;
  if (stage === "queued") return <Clock className="size-4 text-amber-600" />;
  return <Loader2 className="size-4 animate-spin text-sky-600" />;
}

function UploadRow({ r }: { r: Row }) {
  return (
    <li className="space-y-1 rounded-md border px-3 py-2">
      <div className="flex items-center gap-2">
        <StageIcon stage={r.stage} />
        <span className="min-w-0 flex-1 truncate text-sm" title={r.name}>
          {r.name}
        </span>
        {r.size !== null && <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{formatBytes(r.size)}</span>}
        <StatusBadge entry={[stageLabel(r), STAGE_TONE[r.stage]]} />
      </div>
      {r.stage === "uploading" && <Progress value={r.progress * 100} className="h-1.5" />}
      {r.note && <p className={r.stage === "failed" ? "text-xs whitespace-pre-wrap text-destructive" : "text-xs text-muted-foreground"}>{r.note}</p>}
    </li>
  );
}

/** Ô mẫu chưa vào bài được (đang chờ / đang xử lý / lỗi): không có link xem, chỉ báo trạng thái. */
/** Ngữ cảnh riêng của mẫu (tuỳ chọn) + nút sửa (chỉ khi dự án còn nháp). */
function SampleQuestion({ s, editable, onSaved, projectId }: { s: Sample; editable: boolean; onSaved: () => void; projectId: string }) {
  const own = s.question?.trim();
  return (
    <div className="flex items-start gap-1">
      <CircleHelp className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
      <p className={`line-clamp-2 min-w-0 flex-1 text-[11px] leading-4 ${own ? "" : "italic text-muted-foreground"}`} title={own || undefined}>
        {own || "Không có ngữ cảnh riêng"}
      </p>
      {editable && (
        <ActionDialog
          trigger={
            <button type="button" className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Đặt ngữ cảnh riêng cho câu">
              <Pencil className="size-3" />
            </button>
          }
          title="Ngữ cảnh riêng của câu"
          description="Hiện ở đầu câu. Bỏ trống để xoá."
          fields={[{ name: "question", label: "Ngữ cảnh / câu hỏi riêng", type: "textarea", defaultValue: s.question ?? "", placeholder: "vd: Có bao nhiêu người trong ảnh?" }]}
          confirmLabel="Lưu"
          successMessage="Đã lưu ngữ cảnh"
          onConfirm={async (v) => {
            await put(`/projects/${projectId}/samples/${s.id}/question`, { question: String(v.question ?? "").trim() || null });
            onSaved();
          }}
        />
      )}
    </div>
  );
}

/** Mẫu chữ (văn bản / cặp / danh sách) — khác ảnh, video, âm thanh: đọc được nội dung là chính, không nén vào ô thu nhỏ. */
export const laMauChu = (modality: string) => modality === "text" || modality === "pair" || modality === "list";

/**
 * Một dòng cho mẫu chữ: số thứ tự, loại + độ dài, rồi NỘI DUNG ĐẦY ĐỦ (cuộn nếu dài) — văn bản một khối, cặp hai cột A / B,
 * danh sách đánh số. Ảnh / video / âm thanh vẫn xếp lưới ô vì xem bằng mắt; chữ thì phải đọc.
 */
export function MauChuDong({ s, stt, children }: { s: Sample; stt: number; children?: ReactNode }) {
  const c = s.content;
  const khoi = "rounded-md border bg-muted/40 p-3 text-sm leading-relaxed whitespace-pre-wrap break-words";
  const doDai =
    s.modality === "pair"
      ? `${(c?.a ?? "").length + (c?.b ?? "").length} ký tự`
      : s.modality === "list"
        ? `${c?.items?.length ?? 0} mục`
        : `${(c?.text ?? "").length} ký tự`;
  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary tabular-nums">#{stt}</span>
        <span>{MODALITY_LABEL[s.modality as keyof typeof MODALITY_LABEL] ?? s.modality}</span>
        {s.ingestState === "ready" && <span>· {doDai}</span>}
        <span className="min-w-0 flex-1 truncate" title={s.originalName}>
          · {s.originalName}
        </span>
        {s.ingestState !== "ready" && <StatusBadge entry={ingestState(s.ingestState)} />}
      </div>
      {s.ingestState !== "ready" ? (
        s.ingestError && <p className="text-xs text-destructive">{s.ingestError}</p>
      ) : s.modality === "pair" ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {(["a", "b"] as const).map((k) => (
            <div key={k} className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground">{k.toUpperCase()}</p>
              <p className={`${khoi} max-h-48 overflow-y-auto`}>{c?.[k]}</p>
            </div>
          ))}
        </div>
      ) : s.modality === "list" ? (
        <ol className={`${khoi} max-h-48 list-decimal space-y-0.5 overflow-y-auto pl-8`}>
          {(c?.items ?? []).slice(0, 30).map((x, i) => (
            <li key={i}>{x}</li>
          ))}
          {(c?.items?.length ?? 0) > 30 && <li className="list-none text-xs text-muted-foreground">… và {(c?.items?.length ?? 0) - 30} mục nữa</li>}
        </ol>
      ) : (
        <p className={`${khoi} max-h-48 overflow-y-auto`}>{c?.text}</p>
      )}
      {children}
    </div>
  );
}

export function PendingTile({ s }: { s: Sample }) {
  const entry = ingestState(s.ingestState);
  return (
    <div className="flex h-28 flex-col items-center justify-center gap-2 rounded bg-muted p-2 text-center">
      {s.ingestState === "failed" ? <AlertCircle className="size-5 text-destructive" /> : s.ingestState === "queued" ? <Clock className="size-5 text-amber-600" /> : <Loader2 className="size-5 animate-spin text-sky-600" />}
      <StatusBadge entry={entry} />
      {s.ingestError && (
        <p className="line-clamp-2 text-[10px] text-destructive" title={s.ingestError}>
          {s.ingestError}
        </p>
      )}
    </div>
  );
}

export function DataTab({ project: p }: { project: Project }) {
  const qc = useQueryClient();
  const [viewer, setViewer] = useState<number | null>(null);
  // Nạp / sửa dữ liệu chỉ khi dịch vụ cho (cờ upload).
  const draft = can(p, "upload").allowed;

  const status = useQuery({
    queryKey: ["sample-status", p.id],
    queryFn: async () => {
      const prev = qc.getQueryData<IngestStatus>(["sample-status", p.id]);
      const next = await api<IngestStatus>(`/projects/${p.id}/samples/status`);
      // Một file ZIP vừa giải nén xong (lần hỏi trước còn chờ): có mẫu mới — làm mới danh sách mẫu + điều kiện publish.
      const wasPending = new Set((prev?.zipImports ?? []).filter(zipPending).map((z) => z.id));
      if ((next.zipImports ?? []).some((z) => wasPending.has(z.id) && !zipPending(z))) {
        void qc.invalidateQueries({ queryKey: ["samples", p.id] });
        void qc.invalidateQueries({ queryKey: ["readiness", p.id] });
      }
      return next;
    },
    // Còn file đang chờ / đang xử lý (kể cả nhập từ nguồn ngoài, mở lại trang) thì tự cập nhật.
    refetchInterval: (q) => {
      const d = q.state.data;
      return d && (d.queued + d.processing > 0 || (d.zipImports ?? []).some(zipPending)) ? 2000 : false;
    },
  });
  const [page, setPage] = useUrlPage();
  const samples = useQuery({
    queryKey: ["samples", p.id, page],
    queryFn: () => api<Paged<Sample>>(`/projects/${p.id}/samples`, { query: { page, pageSize: 24 } }),
    refetchInterval: (q) => ((q.state.data?.items ?? []).some((x) => x.ingestState === "queued" || x.ingestState === "processing") ? 3000 : false),
  });

  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [textResult, setTextResult] = useState<IngestResult | null>(null);
  const [text, setText] = useState("");
  const [urls, setUrls] = useState("");
  const [drive, setDrive] = useState("");
  const [s3, setS3] = useState({ endpoint: "", region: "ap-southeast-1", bucket: "", prefix: "", accessKey: "", secretKey: "" });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["sample-status", p.id] });
    void qc.invalidateQueries({ queryKey: ["samples", p.id] });
    void qc.invalidateQueries({ queryKey: ["readiness", p.id] });
  };

  const patch = (uid: string, fields: Partial<Row>) => setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...fields } : r)));

  // Theo dõi từng file đã đăng ký: hỏi server tiến trình nạp của đúng các mẫu đó cho tới khi xong.
  const rowsRef = useRef<Row[]>([]);
  useEffect(() => {
    rowsRef.current = rows;
  });
  const hasPending = rows.some(isPending);
  useEffect(() => {
    if (!hasPending) return;
    let stopped = false;
    const poll = async () => {
      const ids = rowsRef.current.filter(isPending).map((r) => r.sampleId!);
      if (ids.length === 0) return;
      try {
        const found = new Map<string, Sample>();
        for (let i = 0; i < ids.length; i += 100) {
          const res = await api<Paged<Sample>>(`/projects/${p.id}/samples`, { query: { ids: ids.slice(i, i + 100).join(",") } });
          for (const s of res.items) found.set(s.id, s);
        }
        if (stopped) return;
        setRows((prev) =>
          prev.map((r) => {
            const s = r.sampleId ? found.get(r.sampleId) : undefined;
            return s && isPending(r) ? { ...r, ...stageFromSample(s) } : r;
          }),
        );
        void qc.invalidateQueries({ queryKey: ["sample-status", p.id] });
        void qc.invalidateQueries({ queryKey: ["samples", p.id] });
        void qc.invalidateQueries({ queryKey: ["readiness", p.id] });
      } catch {
        // Mạng chập chờn: lần hỏi sau sẽ thử lại.
      }
    };
    const timer = setInterval(() => void poll(), 1500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [hasPending, p.id, qc]);

  /** Mẫu server đã nhận → từng dòng chuyển sang theo dõi bằng mã mẫu; dòng bị bỏ qua báo lỗi kèm lý do. */
  function applyAccepted(sent: Row[], res: IngestResult) {
    const byIndex = new Map(res.accepted.map((a) => [a.index, a.sampleId]));
    sent.forEach((row, idx) => {
      const sampleId = byIndex.get(idx);
      if (sampleId) patch(row.uid, { stage: "queued", sampleId, progress: 1 });
      else patch(row.uid, { stage: "failed", note: reasonFor(res.errors, idx) });
    });
  }

  async function uploadFiles(files: File[]) {
    const mine: Row[] = files.map((f) => ({ uid: crypto.randomUUID(), name: f.name, size: f.size, stage: "uploading", progress: 0 }));
    setRows((prev) => [...mine, ...prev]);
    setBusy(true);
    try {
      for (let i = 0; i < files.length; i += FILES_PER_BATCH) {
        const chunk = files.slice(i, i + FILES_PER_BATCH);
        const chunkRows = mine.slice(i, i + FILES_PER_BATCH);
        let slots: { name: string; key: string; uploadUrl: string }[];
        try {
          slots = await post<{ name: string; key: string; uploadUrl: string }[]>(`/projects/${p.id}/uploads`, { files: chunk.map((f) => ({ name: f.name, sizeBytes: f.size })) });
        } catch (e) {
          chunkRows.forEach((r) => patch(r.uid, { stage: "failed", note: errorMessage(e) }));
          continue;
        }

        const keys: (string | null)[] = chunk.map(() => null);
        await runPool(
          chunk.map((f, k) => async () => {
            try {
              await uploadToSignedUrl(slots[k].uploadUrl, f, (fraction) => patch(chunkRows[k].uid, { progress: fraction }));
              keys[k] = slots[k].key;
            } catch (e) {
              patch(chunkRows[k].uid, { stage: "failed", note: errorMessage(e) });
            }
          }),
          PARALLEL_UPLOADS,
        );

        const sent = chunkRows.filter((_, k) => keys[k] !== null);
        if (sent.length === 0) continue;
        sent.forEach((r) => patch(r.uid, { stage: "registering", progress: 1 }));
        try {
          const res = await post<IngestResult>(`/projects/${p.id}/samples`, {
            rows: chunkRows.flatMap((r, k) => (keys[k] !== null ? [{ file: keys[k], name: r.name }] : [])),
          });
          applyAccepted(sent, res);
        } catch (e) {
          sent.forEach((r) => patch(r.uid, { stage: "failed", note: errorMessage(e) }));
        }
      }
    } finally {
      setBusy(false);
      refresh();
    }
  }

  /**
   * ZIP ảnh đi đúng đường upload thẳng như file thường: xin link → PUT lên kho (có %) → đăng ký phiếu giải nén (202).
   * Giải nén, kiểm tra từng ảnh, bỏ ảnh trùng chạy nền — rời trang vẫn tiếp tục, mở lại thấy ở “Tiến trình xử lý”.
   */
  async function uploadZip(f: File) {
    const uid = crypto.randomUUID();
    setRows((prev) => [{ uid, name: f.name, size: f.size, stage: "uploading", progress: 0 }, ...prev]);
    setBusy(true);
    try {
      const [slot] = await post<{ name: string; key: string; uploadUrl: string }[]>(`/projects/${p.id}/uploads`, { files: [{ name: f.name, sizeBytes: f.size }] });
      await uploadToSignedUrl(slot.uploadUrl, f, (fraction) => patch(uid, { progress: fraction }));
      patch(uid, { stage: "registering", progress: 1 });
      const z = await post<ZipImport>(`/projects/${p.id}/samples/zip`, { key: slot.key, name: f.name });
      patch(uid, { zipId: z.id, ...stageFromZip(z) });
    } catch (e) {
      patch(uid, { stage: "failed", note: errorMessage(e) });
    } finally {
      setBusy(false);
      refresh();
    }
  }

  async function importSource(body: unknown) {
    setBusy(true);
    try {
      const res = await post<IngestResult>(`/projects/${p.id}/samples/import`, body);
      setRows((prev) => [
        ...res.accepted.map<Row>((a) => ({ uid: crypto.randomUUID(), name: a.name, size: null, stage: "queued", progress: 1, sampleId: a.sampleId, external: true })),
        ...prev,
      ]);
      toast.success(`Đã nhận ${res.queued} file — hệ thống đang tải về và xử lý`);
      if (res.skipped > 0) toast.warning(`${res.skipped} file bị bỏ qua: ${res.errors.slice(0, 2).join("; ")}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      refresh();
    }
  }

  /** Gửi các dòng (đã đúng định dạng) — chia nhiều lần nếu hơn 1.000 dòng. Trả true khi gửi xong. */
  async function postRows(parsed: unknown[]): Promise<boolean> {
    setBusy(true);
    try {
      const total: IngestResult = { received: 0, ready: 0, queued: 0, skipped: 0, errors: [], accepted: [] };
      for (let i = 0; i < parsed.length; i += ROWS_PER_REQUEST) {
        const res = await post<IngestResult>(`/projects/${p.id}/samples`, { rows: parsed.slice(i, i + ROWS_PER_REQUEST) });
        total.received += res.received;
        total.ready += res.ready;
        total.skipped += res.skipped;
        total.errors.push(...res.errors.map((e) => (i === 0 ? e : `(đợt ${i / ROWS_PER_REQUEST + 1}) ${e}`)));
      }
      setTextResult(total);
      toast.success(`Đã nạp ${total.ready} câu`);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
      refresh();
    }
  }

  async function submitRows() {
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    let parsed: unknown[];
    try {
      parsed = lines.map((l) => JSON.parse(l));
    } catch {
      toast.error("Mỗi dòng phải là một JSON hợp lệ");
      return;
    }
    if (await postRows(parsed)) setText("");
  }

  async function removeFailed() {
    try {
      const r = await del<{ deleted: number }>(`/projects/${p.id}/samples/failed`);
      toast.success(`Đã xoá ${r.deleted} câu lỗi`);
      setRows((prev) => prev.filter((x) => x.stage !== "failed" || !x.sampleId));
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const isFile = ["image", "audio", "video"].includes(p.modality);
  const st = status.data;
  const zipBusy = (st?.zipImports ?? []).filter(zipPending).length;
  const inProgress = st ? st.queued + st.processing + zipBusy : 0;
  const total = st ? st.queued + st.processing + st.ready + st.failed : 0;
  // Dòng ZIP lấy chặng từ phiếu giải nén trên server (GET samples/status tự hỏi lại khi còn phiếu chờ). ZIP của dự án
  // mà trang này chưa có dòng (mở lại trang khi đang giải nén) vẫn hiện để biết còn việc nền.
  const zipById = new Map((st?.zipImports ?? []).map((z) => [z.id, z]));
  const shownRows = rows.map((r) => {
    const z = r.zipId ? zipById.get(r.zipId) : undefined;
    return z ? { ...r, ...stageFromZip(z) } : r;
  });
  const serverZipRows: Row[] = (st?.zipImports ?? [])
    .filter((z) => !rows.some((r) => r.zipId === z.id))
    .map((z) => ({ uid: z.id, name: z.name, size: z.sizeBytes, progress: 1, zipId: z.id, ...stageFromZip(z) }));
  const allRows = [...shownRows, ...serverZipRows];
  const showProgress = allRows.length > 0 || total > 0;

  return (
    <div className="space-y-6">
      {draft ? (
        <Card>
          <CardHeader>
            <CardTitle>Nạp dữ liệu</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs defaultValue={isFile ? "files" : "manual"}>
              <TabsList className="flex-wrap">
                {isFile && <TabsTrigger value="files">Tải file lên</TabsTrigger>}
                {p.modality === "image" && <TabsTrigger value="zip">File ZIP ảnh</TabsTrigger>}
                {!isFile && <TabsTrigger value="manual">Nhập tay</TabsTrigger>}
                {!isFile && <TabsTrigger value="rows">Dán JSONL (hàng loạt)</TabsTrigger>}
                {isFile && <TabsTrigger value="import">Nhập từ nguồn ngoài</TabsTrigger>}
              </TabsList>
              {isFile && (
                <TabsContent value="files" className="space-y-2 pt-3">
                  <p className="text-sm text-muted-foreground">Mỗi file ≤ 5 GB. Đuôi cho phép: {ACCEPT[p.modality]}.</p>
                  <label className={busy ? "pointer-events-none opacity-50" : ""}>
                    <input
                      type="file"
                      multiple
                      accept={ACCEPT[p.modality]}
                      className="hidden"
                      onChange={(e) => {
                        const files = e.target.files ? Array.from(e.target.files) : [];
                        e.target.value = "";
                        if (files.length > 0) void uploadFiles(files);
                      }}
                    />
                    <span className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-4 py-6 text-sm hover:bg-muted">
                      <Upload className="size-4" /> Chọn nhiều file
                    </span>
                  </label>
                </TabsContent>
              )}
              {p.modality === "image" && (
                <TabsContent value="zip" className="space-y-2 pt-3">
                  <p className="text-sm text-muted-foreground">Chỉ nhận jpg / png / webp trong ZIP (≤ 200 MB). Có thể rời trang trong lúc chờ xử lý.</p>
                  <label className={busy ? "pointer-events-none opacity-50" : ""}>
                    <input
                      type="file"
                      accept=".zip"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void uploadZip(f);
                      }}
                    />
                    <span className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-4 py-6 text-sm hover:bg-muted">
                      {busy ? <Loader2 className="size-4 animate-spin" /> : <FileArchive className="size-4" />} Chọn file ZIP
                    </span>
                  </label>
                </TabsContent>
              )}
              {!isFile && (
                <TabsContent value="manual" className="space-y-2 pt-3">
                  <p className="text-sm text-muted-foreground">
                    Có nhiều câu sẵn trong file thì dùng tab “Dán JSONL”.
                  </p>
                  <ManualRows modality={p.modality} busy={busy} onSubmit={postRows} />
                  {textResult && (
                    <Alert variant={textResult.skipped > 0 ? "destructive" : "default"}>
                      <AlertTitle>
                        Đã nạp {textResult.ready} câu{textResult.skipped > 0 ? `, bỏ qua ${textResult.skipped} dòng` : ""}
                      </AlertTitle>
                      {textResult.errors.length > 0 && (
                        <AlertDescription>
                          <ul className="list-disc pl-4">
                            {textResult.errors.map((e, i) => (
                              <li key={i}>{e}</li>
                            ))}
                          </ul>
                        </AlertDescription>
                      )}
                    </Alert>
                  )}
                </TabsContent>
              )}
              {!isFile && (
                <TabsContent value="rows" className="space-y-2 pt-3">
                  <p className="text-sm text-muted-foreground">
                    Mỗi dòng một JSON: <code className="text-xs">{ROW_HINT[p.modality]}</code>.
                  </p>
                  <Textarea rows={8} className="font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder={ROW_HINT[p.modality]} />
                  <div className="flex gap-2">
                    <Button onClick={() => void submitRows()} disabled={busy || !text.trim()}>
                      {busy ? <Loader2 className="animate-spin" /> : <FileUp />} Nạp {text.split("\n").filter((l) => l.trim()).length} dòng
                    </Button>
                    <label>
                      <input type="file" accept=".jsonl,.json,.txt" className="hidden" onChange={async (e) => e.target.files?.[0] && setText(await e.target.files[0].text())} />
                      <span className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-sm hover:bg-muted">Mở file .jsonl</span>
                    </label>
                  </div>
                  {textResult && (
                    <Alert variant={textResult.skipped > 0 ? "destructive" : "default"}>
                      <AlertTitle>
                        Đã nạp {textResult.ready} câu{textResult.skipped > 0 ? `, bỏ qua ${textResult.skipped} dòng` : ""}
                      </AlertTitle>
                      {textResult.errors.length > 0 && (
                        <AlertDescription>
                          <ul className="list-disc pl-4">
                            {textResult.errors.map((e, i) => (
                              <li key={i}>{e}</li>
                            ))}
                          </ul>
                        </AlertDescription>
                      )}
                    </Alert>
                  )}
                </TabsContent>
              )}
              {isFile && (
                <TabsContent value="import" className="space-y-4 pt-3">
                  <Tabs defaultValue="urls">
                    <TabsList>
                      <TabsTrigger value="urls">Danh sách URL</TabsTrigger>
                      <TabsTrigger value="s3">Amazon S3</TabsTrigger>
                      <TabsTrigger value="drive">Google Drive</TabsTrigger>
                    </TabsList>
                    <TabsContent value="urls" className="space-y-2 pt-3">
                      <Textarea rows={5} value={urls} onChange={(e) => setUrls(e.target.value)} placeholder="https://.../a.jpg (mỗi dòng một URL công khai)" />
                      <Button disabled={busy || !urls.trim()} onClick={() => void importSource({ source: "urls", urls: urls.split("\n").map((u) => u.trim()).filter(Boolean) })}>
                        <CloudDownload /> Nhập
                      </Button>
                    </TabsContent>
                    <TabsContent value="s3" className="space-y-2 pt-3">
                      <div className="grid gap-2 sm:grid-cols-3">
                        {(["endpoint", "region", "bucket", "prefix", "accessKey", "secretKey"] as const).map((k) => (
                          <Field key={k} label={k}>
                            <Input type={k === "secretKey" ? "password" : "text"} value={s3[k]} onChange={(e) => setS3({ ...s3, [k]: e.target.value })} placeholder={k === "endpoint" ? "trống = AWS" : ""} />
                          </Field>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">Khoá bí mật chỉ dùng một lần, không được lưu lại.</p>
                      <Button disabled={busy || !s3.bucket} onClick={() => void importSource({ source: "s3", s3: { ...s3, endpoint: s3.endpoint || null } })}>
                        <CloudDownload /> Nhập từ S3
                      </Button>
                    </TabsContent>
                    <TabsContent value="drive" className="space-y-2 pt-3">
                      <Textarea rows={4} value={drive} onChange={(e) => setDrive(e.target.value)} placeholder="https://drive.google.com/file/d/... (mỗi dòng một link chia sẻ công khai)" />
                      <Button disabled={busy || !drive.trim()} onClick={() => void importSource({ source: "gdrive", googleDrive: { links: drive.split("\n").map((u) => u.trim()).filter(Boolean) } })}>
                        <CloudDownload /> Nhập từ Drive
                      </Button>
                    </TabsContent>
                  </Tabs>
                </TabsContent>
              )}
            </Tabs>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">Dự án đã đăng — không nạp thêm dữ liệu được.</p>
      )}

      {showProgress && (
        <Card>
          <CardHeader>
            <CardTitle>Tiến trình xử lý</CardTitle>
            <CardDescription>
              Chỉ file đã xử lý mới thành câu hỏi trong bài.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {total > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <StatusBadge entry={["Chờ xử lý " + (st?.queued ?? 0), "warning"]} />
                  <StatusBadge entry={["Đang xử lý " + (st?.processing ?? 0), "info"]} />
                  <StatusBadge entry={["Đã xử lý " + (st?.ready ?? 0), "success"]} />
                  {(st?.failed ?? 0) > 0 && <StatusBadge entry={["Lỗi " + st!.failed, "danger"]} />}
                  {(st?.skippedDuplicates ?? 0) > 0 && <span className="text-xs text-muted-foreground">Đã bỏ qua {st!.skippedDuplicates} file trùng nội dung với câu đã có</span>}
                  {draft && ((st?.failed ?? 0) > 0 || (st?.zipImports ?? []).some((z) => z.status === "failed")) && (
                    <Button variant="ghost" size="sm" className="ml-auto" onClick={() => void removeFailed()}>
                      <Trash2 /> Xoá câu lỗi
                    </Button>
                  )}
                </div>
                <Progress value={total === 0 ? 0 : (((st?.ready ?? 0) + (st?.failed ?? 0)) / total) * 100} />
                <p className="text-xs text-muted-foreground">
                  {inProgress > 0
                    ? `Còn ${inProgress} file đang xử lý${zipBusy > 0 ? ` (trong đó ${zipBusy} file ZIP đang chờ / đang giải nén)` : ""} — có thể rời trang, hệ thống vẫn tiếp tục.`
                    : "Đã xử lý xong tất cả file."}
                </p>
              </div>
            )}
            {allRows.length > 0 && (
              <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {allRows.slice(0, 300).map((r) => (
                  <UploadRow key={r.uid} r={r} />
                ))}
                {allRows.length > 300 && <li className="text-center text-xs text-muted-foreground">…và {allRows.length - 300} file nữa (xem ở danh sách câu bên dưới).</li>}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Câu ({samples.data?.total ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          <QueryState query={samples} empty={(d) => d.items.length === 0}>
            {(d) => (
              <>
                {laMauChu(p.modality) ? (
                  <div className="space-y-3">
                    {d.items.map((s, i) => (
                      <MauChuDong key={s.id} s={s} stt={(d.page - 1) * d.pageSize + i + 1}>
                        <SampleQuestion s={s} editable={draft} onSaved={() => void qc.invalidateQueries({ queryKey: ["samples", p.id] })} projectId={p.id} />
                      </MauChuDong>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {d.items.map((s) => (
                      <div key={s.id} className="space-y-1 rounded-md border p-1.5">
                        {s.ingestState !== "ready" ? (
                          <PendingTile s={s} />
                        ) : s.modality === "image" && s.fileUrl ? (
                          <ImageThumb
                            src={s.fileUrl}
                            name={s.originalName}
                            className="h-28 w-full"
                            onOpen={() => setViewer(d.items.filter((x) => x.modality === "image" && x.fileUrl).findIndex((x) => x.id === s.id))}
                          />
                        ) : (
                          <SampleThumb s={s} />
                        )}
                        <p className="truncate text-xs" title={s.originalName}>
                          {s.originalName}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {s.metadata.width ? `${s.metadata.width}×${s.metadata.height}` : s.metadata.durationSec ? `${s.metadata.durationSec}s` : ""} {formatBytes(s.sizeBytes)}
                        </p>
                        <SampleQuestion s={s} editable={draft} onSaved={() => void qc.invalidateQueries({ queryKey: ["samples", p.id] })} projectId={p.id} />
                      </div>
                    ))}
                  </div>
                )}
                <ImageViewer
                  images={d.items.filter((x) => x.modality === "image" && x.fileUrl).map((x) => ({ src: x.fileUrl!, name: x.originalName }))}
                  index={viewer}
                  onIndexChange={setViewer}
                />
                <Pager page={d.page} pageSize={d.pageSize} total={d.total} onChange={setPage} />
              </>
            )}
          </QueryState>
        </CardContent>
      </Card>
    </div>
  );
}
