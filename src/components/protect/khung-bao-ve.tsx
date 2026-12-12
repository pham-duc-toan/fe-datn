"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { EyeOff, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { debuggerBiDung, devtoolsDangMo, viewerCodeCuaKhach } from "./ma-nguoi-xem";

export { viewerCodeCuaKhach };

/**
 * KHUNG BẢO VỆ (C24, kiến trúc 3.73) — chế độ làm bài "phòng thi" cho trang làm bài, bài test đầu vào, trang vượt link.
 *
 * ĐÂY LÀ LỚP RĂN ĐE, KHÔNG PHẢI BẢO MẬT TUYỆT ĐỐI. Trang web không thể chặn quay màn hình, điện thoại chụp màn hình,
 * DevTools mở từ menu trình duyệt, tắt JavaScript hay trình duyệt khác. Mục tiêu: (1) khó lấy dữ liệu hàng loạt bằng thao tác
 * thường, (2) ảnh / video bị lộ ra ngoài mang MÃ NGƯỜI XEM nên admin tra ra được tài khoản.
 *
 * Gồm: chữ mờ lặp chéo mang mã người xem (vẽ canvas, tự gắn lại nếu bị xoá khỏi DOM), làm mờ nội dung khi cửa sổ mất focus
 * hoặc tab bị ẩn, chặn chuột phải / kéo thả / chọn chữ / sao chép / in, chặn phím tắt DevTools - xem nguồn - lưu - in.
 */

/** Mã người xem của chính mình (`GET /me/profile`). `undefined` khi đang tải; lỗi tải thì dùng mã giữ chỗ để không chặn việc làm bài. */
export function useViewerCode(): string | undefined {
  const q = useQuery({ queryKey: ["profile"], queryFn: () => api<{ viewerCode?: string | null }>("/me/profile"), staleTime: 5 * 60_000 });
  if (q.isPending) return undefined;
  return q.data?.viewerCode || "????????";
}

type KetQuaTai = { ok: true; blob: Blob } | { ok: false; http: number };

/**
 * Bộ nhớ đệm file của câu (tối đa 2 mục: câu đang xem + câu kế tiếp) — lớp 4 "không nạp trước cả bài". Mục cũ nhất bị bỏ
 * khi thêm mục mới. Lỗi thì không giữ lại để lần sau tải lại với link mới.
 */
const DEM = new Map<string, Promise<KetQuaTai>>();
const DEM_TOI_DA = 2;

function taiFile(url: string): Promise<KetQuaTai> {
  const co = DEM.get(url);
  if (co) return co;
  const p: Promise<KetQuaTai> = fetch(url, { credentials: "omit", cache: "no-store" })
    .then(async (res): Promise<KetQuaTai> => (res.ok ? { ok: true, blob: await res.blob() } : { ok: false, http: res.status }))
    .catch((): KetQuaTai => ({ ok: false, http: 0 }));
  DEM.set(url, p);
  while (DEM.size > DEM_TOI_DA) DEM.delete(DEM.keys().next().value as string);
  void p.then((r) => {
    if (!r.ok && DEM.get(url) === p) DEM.delete(url);
  });
  return p;
}

/** Nạp sẵn file của câu kế tiếp (không tạo blob URL; bỏ qua nếu lỗi). */
export function napTruocFile(url: string | null | undefined): void {
  if (url) void taiFile(url);
}

type BlobState = { forUrl: string; blob: string | null; failed: boolean; http: number | null };

/**
 * Tải file qua `fetch` rồi trả blob URL (trang không còn thẻ mang link thật của máy chủ). Blob URL được thu hồi khi đổi
 * file / rời câu. `url` null → không làm gì. Lỗi: `failed` + mã HTTP (410 / 403 = link hết hạn, cần lấy link mới).
 */
export function useBlobUrl(url: string | null | undefined): { blobUrl: string | null; loading: boolean; failed: boolean; http: number | null } {
  const [st, setSt] = useState<BlobState | null>(null);
  useEffect(() => {
    if (!url) return;
    let huy = false;
    let made: string | null = null;
    void taiFile(url).then((r) => {
      if (huy) return;
      if (!r.ok) {
        setSt({ forUrl: url, blob: null, failed: true, http: r.http });
        return;
      }
      made = URL.createObjectURL(r.blob);
      setSt({ forUrl: url, blob: made, failed: false, http: null });
    });
    return () => {
      huy = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [url]);
  if (!url) return { blobUrl: null, loading: false, failed: false, http: null };
  if (!st || st.forUrl !== url) return { blobUrl: null, loading: true, failed: false, http: null };
  return { blobUrl: st.blob, loading: false, failed: st.failed, http: st.http };
}

/** Ảnh vẽ lên <canvas> (không có thẻ <img> để "Lưu ảnh", không kéo thả được). `src` nên là blob URL. */
export function CanvasImage({ src, onError, className }: { src: string; onError?: () => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const errRef = useRef(onError);
  useEffect(() => {
    errRef.current = onError;
  }, [onError]);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const img = new window.Image();
    img.onload = () => {
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d")?.drawImage(img, 0, 0);
    };
    img.onerror = () => errRef.current?.();
    img.src = src;
  }, [src]);
  return <canvas ref={ref} className={cn("mx-auto max-h-[70vh] max-w-full rounded-md border object-contain", className)} />;
}

const PHIM_CHAN = (e: KeyboardEvent): boolean => {
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === "F12") return true;
  if (ctrl && e.shiftKey && (k === "i" || k === "j" || k === "c")) return true;
  if (ctrl && (k === "u" || k === "s" || k === "p")) return true;
  if (e.metaKey && e.altKey && (k === "i" || k === "j" || k === "c" || k === "u")) return true;
  return false;
};

/** Vẽ chữ mờ lặp chéo "MÃ  HH:mm" lát kín khung; `dich` làm cả lớp trôi vị trí mỗi lần vẽ lại. */
function ve(c: HTMLCanvasElement, w: number, h: number, ma: string, dich: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  const g = c.getContext("2d");
  if (!g) return;
  g.scale(dpr, dpr);
  g.clearRect(0, 0, w, h);
  const d = new Date();
  const chu = `${ma}  ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  g.font = "600 14px ui-monospace, Menlo, Consolas, monospace";
  g.textBaseline = "middle";
  const rong = g.measureText(chu).width + 70;
  const cao = 76;
  g.rotate(-Math.PI / 7);
  const duong = Math.hypot(w, h);
  for (let y = -duong; y < duong * 1.2; y += cao) {
    const lech = (Math.round(y / cao) % 2 ? rong / 2 : 0) + dich;
    for (let x = -duong; x < duong * 1.2; x += rong) {
      const px = x + lech;
      g.lineWidth = 3;
      g.strokeStyle = "rgba(0,0,0,0.14)";
      g.strokeText(chu, px, y);
      g.fillStyle = "rgba(255,255,255,0.38)";
      g.fillText(chu, px, y);
    }
  }
}

const STYLE_LOP = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;mix-blend-mode:normal;opacity:1;display:block;visibility:visible;";

export function KhungBaoVe({
  viewerCode,
  children,
  allowSelect = false,
  className,
}: {
  /** Mã người xem; `undefined` = đang tải (chưa hiện nội dung). */
  viewerCode: string | undefined;
  children: ReactNode;
  /** Cho bôi chữ trong khung (chỉ khi công cụ cần chọn chữ, ví dụ đánh dấu đoạn văn bản). */
  allowSelect?: boolean;
  className?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [che, setChe] = useState(false);
  const [devtools, setDevtools] = useState(false);
  const cheTam = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mờ khi mất focus / tab ẩn / bấm PrintScreen.
  useEffect(() => {
    const kiem = () => setChe(document.visibilityState === "hidden" || !document.hasFocus());
    const roi = () => setChe(true);
    window.addEventListener("blur", roi);
    window.addEventListener("focus", kiem);
    document.addEventListener("visibilitychange", kiem);
    const phim = (e: KeyboardEvent) => {
      if (PHIM_CHAN(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const phimLen = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen") {
        try {
          void navigator.clipboard?.writeText("").catch(() => undefined);
        } catch {
          /* trình duyệt không cho ghi clipboard — vẫn mờ 2 giây */
        }
        setChe(true);
        if (cheTam.current) clearTimeout(cheTam.current);
        cheTam.current = setTimeout(kiem, 2000);
      }
    };
    window.addEventListener("keydown", phim, true);
    window.addEventListener("keyup", phimLen, true);
    const truocIn = () => setChe(true);
    window.addEventListener("beforeprint", truocIn);
    window.addEventListener("afterprint", kiem);
    kiem();
    return () => {
      window.removeEventListener("blur", roi);
      window.removeEventListener("focus", kiem);
      document.removeEventListener("visibilitychange", kiem);
      window.removeEventListener("keydown", phim, true);
      window.removeEventListener("keyup", phimLen, true);
      window.removeEventListener("beforeprint", truocIn);
      window.removeEventListener("afterprint", kiem);
      if (cheTam.current) clearTimeout(cheTam.current);
    };
  }, []);

  // Dò DevTools đang mở: LỚP PHỤ YẾU (không phải bảo mật). Hai tín hiệu: (1) cửa sổ bị chiếm thêm chỗ (DevTools gắn vào
  // cửa sổ) — chỉ báo khi lệch giữ ổn định từ 1 giây trở lên và đã bù zoom trình duyệt; (2) bẫy `debugger` đo thời gian
  // (chỉ dừng khi DevTools mở). DevTools mở ở cửa sổ riêng, tắt JavaScript hay trình duyệt khác vẫn qua được.
  useEffect(() => {
    const dpr0 = window.devicePixelRatio || 1;
    let nenDoc = Infinity;
    let lienTiep = 0;
    const kiem = () => {
      const zoom = (window.devicePixelRatio || 1) / dpr0;
      nenDoc = Math.min(nenDoc, window.outerHeight - window.innerHeight * zoom);
      const lech = devtoolsDangMo({ outerW: window.outerWidth, innerW: window.innerWidth, outerH: window.outerHeight, innerH: window.innerHeight, zoom }, nenDoc);
      lienTiep = lech ? lienTiep + 1 : 0;
      const t0 = performance.now();
      debugger;
      const dung = debuggerBiDung(performance.now() - t0);
      setDevtools(dung || lienTiep >= 2);
    };
    const nhip = setInterval(kiem, 500);
    return () => clearInterval(nhip);
  }, []);

  // Lớp chữ mờ: tạo bằng DOM thuần, trôi vị trí mỗi 5 giây, gắn lại nếu bị xoá / sửa kiểu.
  // Trình duyệt chuẩn hoá chuỗi style ("inset:0" → "inset: 0px") nên KHÔNG so với hằng STYLE_LOP mà so với bản chuẩn hoá
  // (`chuan`, tính một lần). Chỉ ghi lại style khi thật sự lệch, và bỏ các bản ghi do chính mình gây ra (takeRecords) —
  // nếu không, mỗi lần ghi style lại đánh thức observer, observer lại ghi style … và trang đứng hình.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !viewerCode) return;
    const mau = document.createElement("canvas");
    mau.style.cssText = STYLE_LOP;
    const chuan = mau.style.cssText;
    let c: HTMLCanvasElement | null = null;
    let dich = 0;
    let mo: MutationObserver | null = null;
    const nguyen = () => !!c && c.parentElement === box && c.style.cssText === chuan && !c.hidden && c.className === "";
    const dung = () => {
      if (!c) {
        c = document.createElement("canvas");
        c.setAttribute("aria-hidden", "true");
        c.setAttribute("data-ma-nguoi-xem", "");
        mo?.observe(c, { attributes: true, attributeFilter: ["style", "class", "hidden"] });
      }
      if (c.style.cssText !== chuan) c.style.cssText = STYLE_LOP;
      if (c.hidden) c.hidden = false;
      if (c.className !== "") c.className = "";
      if (c.parentElement !== box) box.appendChild(c);
      ve(c, box.clientWidth, box.clientHeight, viewerCode, dich);
      mo?.takeRecords();
    };
    mo = new MutationObserver(() => {
      if (!nguyen()) dung();
    });
    mo.observe(box, { childList: true });
    dung();
    const nhip = setInterval(() => {
      dich = (dich + 37) % 400;
      dung();
    }, 5000);
    const ro = new ResizeObserver(dung);
    ro.observe(box);
    return () => {
      clearInterval(nhip);
      ro.disconnect();
      mo?.disconnect();
      c?.remove();
    };
  }, [viewerCode]);

  const chan = (e: { preventDefault: () => void }) => e.preventDefault();
  return (
    <div
      ref={boxRef}
      data-khung-bao-ve=""
      onContextMenu={chan}
      onDragStart={chan}
      onCopy={chan}
      onCut={chan}
      onSelectCapture={allowSelect ? undefined : chan}
      className={cn("relative isolate", !allowSelect && "select-none [-webkit-touch-callout:none]", "[&_img]:[-webkit-user-drag:none]", className)}
    >
      {viewerCode === undefined ? (
        <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">Đang chuẩn bị…</div>
      ) : (
        <div className={cn("transition-[filter] duration-150", (che || devtools) && "pointer-events-none blur-2xl", devtools && "invisible")}>{children}</div>
      )}
      {che && !devtools && (
        <div role="button" tabIndex={0} onClick={() => setChe(false)} className="absolute inset-0 z-40 flex cursor-pointer flex-col items-center justify-center gap-2 bg-background/70 text-center">
          <EyeOff className="size-6" />
          <p className="font-medium">Quay lại để tiếp tục làm bài</p>
          <p className="text-sm text-muted-foreground">Nội dung được ẩn khi bạn rời trang. Đồng hồ làm bài vẫn chạy.</p>
        </div>
      )}
      {devtools && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-2 bg-background text-center">
          <ShieldAlert className="size-6" />
          <p className="font-medium">Đóng công cụ nhà phát triển để tiếp tục</p>
          <p className="text-sm text-muted-foreground">Bài làm của bạn vẫn được giữ.</p>
        </div>
      )}
    </div>
  );
}
