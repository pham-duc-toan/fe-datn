"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleHelp, ImageOff, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Loading } from "@/components/common/states";
import { CanvasImage, KhungBaoVe, napTruocFile, useBlobUrl } from "@/components/protect/khung-bao-ve";
import type { LabelData, LabelSchema, Modality, SampleContent, SampleMeta, Tool } from "@/lib/types";
import { TOOL_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { IMAGE_KINDS, isList, seededBool, seededShuffle, type AnyObj, type SpanObj } from "./schema";
import { ClassificationPanel, NumberPanel, ObjectListPanel, PairwisePanel, RankingPanel, TextPanel } from "./panels";
import { TextSpanView } from "./text-span";
import type { Selection } from "./image-canvas";

const ImageCanvas = dynamic(() => import("./image-canvas"), { ssr: false, loading: () => <Loading label="Đang tải khung vẽ…" /> });
const MediaView = dynamic(() => import("./media-view"), { ssr: false, loading: () => <Loading label="Đang tải trình phát…" /> });

export type WorkspaceProps = {
  schema: LabelSchema;
  modality: Modality;
  fileUrl: string | null;
  content: SampleContent | null;
  metadata: SampleMeta;
  /** Ngữ cảnh / câu hỏi riêng của mẫu (tuỳ chọn) — hiện ở đầu câu. Câu hỏi của từng công cụ lấy từ `schema.tools[].question`. */
  question?: string | null;
  value: LabelData;
  onChange?: (v: LabelData) => void;
  readOnly?: boolean;
  /** Hạt giống xáo trộn hiển thị (sampleId) — trái / phải của cặp, thứ tự danh sách. */
  seed: string;
  /**
   * Gọi khi link file hết hạn (410 / 403) hoặc phát lỗi: trang lấy lại link mới rồi truyền `fileUrl` mới — mẫu sẽ tải lại
   * và (video / âm thanh) phát tiếp đúng vị trí.
   */
  onMediaError?: () => void;
  /**
   * Bật chế độ làm bài có bảo vệ (C24). Không truyền (`protect` bỏ trống) = không bảo vệ,
   * dùng ở trang của chủ dự án / admin.
   */
  protect?: { /** Link file của câu kế tiếp — nạp sẵn (chỉ câu kế, không nạp cả bài). */ prefetchUrl?: string | null };
  /** Gọn cho trang vượt link: chỉ cột công cụ dưới mẫu. */
  stacked?: boolean;
};

export function Workspace({ schema, modality, fileUrl, content, metadata, question, value, onChange, readOnly = false, seed, onMediaError, stacked, protect }: WorkspaceProps) {
  const tools = schema.tools;
  const spatial = tools.filter((t) => isList(t));
  const [activeTool, setActiveTool] = useState<string | null>(readOnly ? null : spatial[0]?.name ?? null);
  const [activeClass, setActiveClass] = useState<Record<string, string>>(() => Object.fromEntries(tools.map((t) => [t.name, t.classes?.[0] ?? ""])));
  const [selected, setSelected] = useState<Selection>(null);
  const [mediaBroken, setMediaBroken] = useState(false);

  const set = useCallback(
    (name: string, v: unknown) => {
      if (!onChange || readOnly) return;
      const next = { ...value };
      if (v === undefined) delete next[name];
      else next[name] = v;
      onChange(next);
    },
    [onChange, readOnly, value],
  );

  const swapped = useMemo(() => seededBool(seed), [seed]);
  const items = useMemo(() => content?.items ?? [], [content]);
  const seedOrder = useMemo(() => seededShuffle(items.map((_, i) => i), seed), [items, seed]);
  const imageTools = tools.filter((t) => IMAGE_KINDS.has(t.kind));
  const spanTools = tools.filter((t) => t.kind === "span");
  const segTools = tools.filter((t) => t.kind === "temporalSegment");
  const trackTools = tools.filter((t) => t.kind === "track");
  const text = content?.text ?? "";

  const handleMediaError = () => {
    setMediaBroken(true);
    onMediaError?.();
  };

  // Chế độ bảo vệ: ảnh / âm thanh / video tải bằng fetch → blob URL. Link hết hạn (410 / 403) thì nhờ trang lấy link mới
  // (tối đa 3 lần cho một link) rồi tải lại; lỗi khác là file hỏng / mất.
  const bvMedia = Boolean(protect) && ["image", "audio", "video"].includes(modality) && Boolean(fileUrl);
  const blob = useBlobUrl(bvMedia ? fileUrl : null);
  const thuLai = useRef(0);
  const prefetchUrl = protect?.prefetchUrl;
  useEffect(() => {
    napTruocFile(prefetchUrl);
  }, [prefetchUrl]);
  const hetHan = bvMedia && blob.failed && (blob.http === 410 || blob.http === 403);
  useEffect(() => {
    if (!hetHan) return;
    if (thuLai.current < 3 && onMediaError) {
      thuLai.current += 1;
      onMediaError();
      // Không lấy được link mới sau 10 giây thì báo không hiển thị được (cleanup huỷ hẹn nếu link mới về kịp).
      const h = setTimeout(() => setMediaBroken(true), 10_000);
      return () => clearTimeout(h);
    }
    setMediaBroken(true);
  }, [hetHan, fileUrl, onMediaError]);
  // Lỗi khác link hết hạn (file mất / hỏng) → không hiển thị được.
  const hong = mediaBroken || (bvMedia && blob.failed && !hetHan);
  // Nguồn thật đưa cho trình vẽ / phát: blob URL khi có bảo vệ (chưa xong thì chưa hiện).
  const nguon = bvMedia ? blob.blobUrl : fileUrl;
  const choNguon = bvMedia && !blob.blobUrl && !blob.failed;

  const listOf = (t: Tool) => ((value[t.name] as AnyObj[] | undefined) ?? []);

  /* ------------------------- khung hiển thị mẫu ------------------------- */
  let sample: React.ReactNode = null;
  if (modality === "image") {
    if (!fileUrl || hong) sample = <BrokenMedia />;
    else if (choNguon || !nguon) sample = <Loading label="Đang tải mẫu…" />;
    else if (imageTools.length > 0)
      sample = (
        <ImageCanvas
          src={nguon}
          width={metadata.width}
          height={metadata.height}
          tools={imageTools}
          data={value}
          activeTool={activeTool}
          activeClass={activeClass}
          selected={selected}
          onSelect={setSelected}
          onChange={(name, l) => set(name, l)}
          readOnly={readOnly}
          onError={handleMediaError}
        />
      );
    else if (protect) sample = <CanvasImage src={nguon} onError={handleMediaError} />;
    else
      // eslint-disable-next-line @next/next/no-img-element
      sample = <img src={fileUrl} alt="Mẫu" onError={handleMediaError} onContextMenu={(e) => e.preventDefault()} className="no-drag mx-auto max-h-[70vh] rounded-md border object-contain" />;
  } else if (modality === "text") {
    sample =
      spanTools.length > 0 ? (
        <TextSpanView
          text={text}
          spanTools={spanTools}
          spans={Object.fromEntries(spanTools.map((t) => [t.name, (value[t.name] as SpanObj[] | undefined) ?? []]))}
          activeTool={activeTool && spanTools.some((t) => t.name === activeTool) ? activeTool : null}
          activeClass={activeTool ? activeClass[activeTool] ?? null : null}
          selected={selected}
          readOnly={readOnly}
          onAdd={(name, s) => {
            const arr = ((value[name] as SpanObj[] | undefined) ?? []).concat([s]);
            set(name, arr);
            setSelected({ tool: name, index: arr.length - 1 });
          }}
          onSelect={setSelected}
        />
      ) : (
        <div className="rounded-md border bg-card p-4 text-[15px] leading-7 whitespace-pre-wrap">{text}</div>
      );
  } else if (modality === "audio" || modality === "video") {
    sample =
      !fileUrl || hong ? (
        <BrokenMedia />
      ) : choNguon || !nguon ? (
        <Loading label="Đang tải mẫu…" />
      ) : (
        <MediaView
          kind={modality}
          src={nguon}
          meta={metadata}
          segTools={segTools}
          trackTools={trackTools}
          data={value}
          activeTool={activeTool}
          activeClass={activeClass}
          selected={selected}
          readOnly={readOnly}
          onChange={(name, l) => set(name, l)}
          onSelect={setSelected}
          onError={handleMediaError}
        />
      );
  } else if (modality === "pair") {
    const left = swapped ? content?.b : content?.a;
    const right = swapped ? content?.a : content?.b;
    sample = (
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          {[left, right].map((txt, i) => (
            <div key={i} className="rounded-md border bg-card p-3">
              <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{i === 0 ? "Bên trái" : "Bên phải"}</div>
              <div className="text-sm whitespace-pre-wrap">{txt}</div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (modality === "list") {
    sample = (
      <div className="space-y-3">
        {!tools.some((t) => t.kind === "ranking") && (
          <ol className="list-decimal space-y-1 pl-6 text-sm">
            {seedOrder.map((i) => (
              <li key={i} className="whitespace-pre-wrap">{items[i]}</li>
            ))}
          </ol>
        )}
      </div>
    );
  }

  /* ------------------------- cột công cụ ------------------------- */
  // Điểm dừng "Câu hỏi" của tour trang làm bài: câu hỏi của công cụ đầu tiên có câu hỏi.
  const firstAsked = tools.find((t) => t.question?.trim())?.name;
  const panels = tools.map((t, idx) => {
    let body: React.ReactNode = null;
    switch (t.kind) {
      case "classification":
        body = <ClassificationPanel tool={t} value={value[t.name] as { labelIds: string[] } | undefined} onChange={(v) => set(t.name, v)} readOnly={readOnly} />;
        break;
      case "freeText":
      case "transcription":
        body = <TextPanel tool={t} value={value[t.name] as { text: string } | undefined} onChange={(v) => set(t.name, v)} readOnly={readOnly} />;
        break;
      case "number":
        body = <NumberPanel tool={t} value={value[t.name] as { value: number } | undefined} onChange={(v) => set(t.name, v)} readOnly={readOnly} />;
        break;
      case "pairwise":
        body = <PairwisePanel tool={t} value={value[t.name] as { choice: string } | undefined} onChange={(v) => set(t.name, v)} readOnly={readOnly} swapped={swapped} />;
        break;
      case "ranking":
        body = <RankingPanel items={items} value={value[t.name] as { order: number[] } | undefined} onChange={(v) => set(t.name, v)} readOnly={readOnly} seedOrder={seedOrder} />;
        break;
      default:
        body = (
          <ObjectListPanel
            tool={t}
            list={listOf(t)}
            onChange={(l) => set(t.name, l)}
            readOnly={readOnly}
            active={activeTool === t.name}
            onActivate={() => {
              setActiveTool(t.name);
              setSelected(null);
            }}
            activeClass={activeClass[t.name] ?? ""}
            onClass={(c) => setActiveClass((m) => ({ ...m, [t.name]: c }))}
            selectedIndex={selected?.tool === t.name ? selected.index : null}
            onSelect={(i) => {
              if (!readOnly) setActiveTool(t.name);
              setSelected(i === null ? null : { tool: t.name, index: i });
            }}
            text={text}
          />
        );
    }
    return (
      <div
        key={t.name}
        data-tool={t.name}
        className={cn(
          "rounded-lg border bg-card p-3 transition-shadow",
          activeTool === t.name && "ring-2 ring-primary/40",
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            {/* Một công cụ: trang ngoài đã đánh số câu, không lặp "Câu 1" ở đây. */}
            {tools.length > 1 ? (
              <>
                <div className="truncate text-sm font-semibold">Câu {idx + 1}</div>
                <div className="text-xs text-muted-foreground">{TOOL_LABEL[t.kind]}{t.allowMultiple ? " · chọn nhiều" : ""}</div>
              </>
            ) : (
              <div className="truncate text-sm font-semibold">{TOOL_LABEL[t.kind]}{t.allowMultiple ? " · chọn nhiều" : ""}</div>
            )}
          </div>
          {t.required !== false ? <Badge variant="secondary">Bắt buộc</Badge> : <Badge variant="outline">Tuỳ chọn</Badge>}
        </div>
        {t.question?.trim() && <ToolQuestion text={t.question.trim()} tour={t.name === firstAsked} />}
        {body}
      </div>
    );
  });

  if (protect) {
    // Văn bản có công cụ đánh dấu đoạn thì phải cho bôi chữ; mọi trường hợp khác chặn chọn / sao chép.
    const choBoiChu = modality === "text" && spanTools.length > 0;
    sample = (
      <KhungBaoVe allowSelect={choBoiChu}>
        {sample}
      </KhungBaoVe>
    );
  }

  const ask = question?.trim() ? <QuestionBanner text={question.trim()} label="Về mẫu này" /> : null;

  if (stacked)
    return (
      <div className="space-y-4">
        {ask}
        <div data-tour="mau">{sample}</div>
        <div className="space-y-3">{panels}</div>
      </div>
    );

  return (
    <div className="space-y-4">
      {ask}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0" data-tour="mau">{sample}</div>
        <div className="space-y-3 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto lg:pr-1">{panels}</div>
      </div>
    </div>
  );
}

/** Ngữ cảnh / câu hỏi riêng của mẫu (tuỳ chọn) — hiện ở đầu câu, trên mẫu. */
export function QuestionBanner({ text, label, className }: { text: string; label?: string; className?: string }) {
  return (
    <div className={cn("flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2.5", className)}>
      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        {label && <div className="text-xs font-medium text-muted-foreground">{label}</div>}
        <p className="text-[15px] leading-6 whitespace-pre-wrap">{text}</p>
      </div>
    </div>
  );
}

/** Câu hỏi của một công cụ — người làm đọc trước rồi mới gán (thay câu hỏi chung + hướng dẫn Markdown đã bỏ). */
export function ToolQuestion({ text, tour = false, className }: { text: string; tour?: boolean; className?: string }) {
  return (
    <div data-tour={tour ? "cau-hoi" : undefined} className={cn("mb-2 flex items-start gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2 py-1.5", className)}>
      <CircleHelp className="mt-0.5 size-4 shrink-0 text-primary" />
      <p className="text-sm leading-5 font-medium whitespace-pre-wrap">{text}</p>
    </div>
  );
}

function BrokenMedia() {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-md border border-dashed text-sm text-muted-foreground">
      <ImageOff className="size-6" /> Không hiển thị được file mẫu.
    </div>
  );
}
