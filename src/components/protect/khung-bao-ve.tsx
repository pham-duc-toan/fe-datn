"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { debuggerBiDung, devtoolsDangMo } from "./do-devtools";

/**
 * KHUNG BẢO VỆ (C24, kiến trúc 3.73) — chế độ làm bài "phòng thi" cho trang làm bài, bài test đầu vào, trang vượt link.
 *
 * ĐÂY LÀ LỚP RĂN ĐE, KHÔNG PHẢI BẢO MẬT TUYỆT ĐỐI. Trang web không thể chặn quay màn hình, điện thoại chụp màn hình,
 * DevTools mở từ menu trình duyệt, tắt JavaScript hay trình duyệt khác. Mục tiêu: khó lấy dữ liệu hàng loạt bằng thao tác thường.
 *
 * Gồm: che nội dung khi cửa sổ mất focus hoặc tab bị ẩn và khi mở công cụ nhà phát triển, chặn chuột phải / kéo thả /
 * chọn chữ / sao chép / in, chặn phím tắt DevTools - xem nguồn - lưu - in.
 *
 * Chỉ có MỘT kiểu che cho mọi lý do: ẩn hẳn nội dung (không làm mờ), dừng âm thanh / video đang phát, hiện thông báo
 * yêu cầu đóng lại (DevTools) hoặc quay lại (rời trang).
 */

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

export function KhungBaoVe({
  children,
  allowSelect = false,
  className,
}: {
  children: ReactNode;
  /** Cho bôi chữ trong khung (chỉ khi công cụ cần chọn chữ, ví dụ đánh dấu đoạn văn bản). */
  allowSelect?: boolean;
  className?: string;
}) {
  const [che, setChe] = useState(false);
  const [devtools, setDevtools] = useState(false);
  const cheTam = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noiDung = useRef<HTMLDivElement>(null);
  const an = che || devtools;

  // Ẩn hình thôi thì tiếng vẫn phát: dừng mọi âm thanh / video trong khung.
  useEffect(() => {
    if (an) noiDung.current?.querySelectorAll<HTMLMediaElement>("audio, video").forEach((m) => m.pause());
  }, [an]);

  // Che khi mất focus / tab ẩn / bấm PrintScreen.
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
          /* trình duyệt không cho ghi clipboard — vẫn che 2 giây */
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

  const chan = (e: { preventDefault: () => void }) => e.preventDefault();
  return (
    <div
      data-khung-bao-ve=""
      onContextMenu={chan}
      onDragStart={chan}
      onCopy={chan}
      onCut={chan}
      onSelectCapture={allowSelect ? undefined : chan}
      // Phím media trên bàn phím vẫn bấm phát được khi đang che → dừng lại ngay.
      onPlayCapture={an ? (e) => (e.target as HTMLMediaElement).pause() : undefined}
      className={cn(
        "relative isolate",
        an && "min-h-40",
        !allowSelect && "select-none [-webkit-touch-callout:none]",
        "[&_img]:[-webkit-user-drag:none]",
        className,
      )}
    >
      {/* opacity-0 (không phải invisible): phần tử con không tự hiện lại được. inert: không bấm / chọn / focus được. */}
      <div ref={noiDung} inert={an} className={cn(an && "opacity-0")}>
        {children}
      </div>
      {an && (
        <div onClick={() => setChe(false)} role="alert" className="absolute inset-0 z-50 flex flex-col items-center justify-center rounded-md border bg-background text-center">
          {/* sticky: nội dung cao hơn màn hình thì thông báo vẫn nằm trong tầm nhìn. */}
          <div className="sticky top-4 bottom-4 flex flex-col items-center gap-2 p-4">
            <EyeOff className="size-6" />
            <p className="font-medium">{devtools ? "Đóng công cụ nhà phát triển để tiếp tục" : "Quay lại để tiếp tục làm bài"}</p>
            <p className="text-sm text-muted-foreground">{devtools ? "Bài làm của bạn vẫn được giữ." : "Đồng hồ làm bài vẫn chạy."}</p>
          </div>
        </div>
      )}
    </div>
  );
}
