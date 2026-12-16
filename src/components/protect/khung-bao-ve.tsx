"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { EyeOff, Maximize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { batToanManHinh, boQuaRoiTrang, choKhongCoDevtools, dangKy, layTrangThai, layTrangThaiServer } from "./trang-thai-bao-ve";

/**
 * KHUNG BẢO VỆ (C24, kiến trúc 3.73) — chế độ làm bài "phòng thi" cho trang làm bài, bài test đầu vào, trang vượt link.
 *
 * ĐÂY LÀ LỚP RĂN ĐE, KHÔNG PHẢI BẢO MẬT TUYỆT ĐỐI. Trang web không thể chặn quay màn hình, điện thoại chụp màn hình,
 * DevTools mở từ menu trình duyệt, tắt JavaScript hay trình duyệt khác. Mục tiêu: khó lấy dữ liệu hàng loạt bằng thao tác thường.
 *
 * Gồm: nội dung chỉ hiện khi trang toàn màn hình (nút của trang hoặc F11); che khi cửa sổ mất focus hoặc tab bị ẩn và khi
 * mở công cụ nhà phát triển; chặn chuột phải trên toàn trang / kéo thả / chọn chữ / sao chép / in, chặn phím tắt DevTools -
 * xem nguồn - lưu - in. Phần dò dùng chung cho cả trang: `trang-thai-bao-ve.ts`.
 *
 * Chỉ có MỘT kiểu che cho mọi lý do: ẩn hẳn nội dung (không làm mờ), dừng âm thanh / video đang phát, hiện thông báo
 * yêu cầu đóng lại (DevTools), bật toàn màn hình, hoặc quay lại (rời trang).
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
  // DevTools đang mở thì chờ đóng rồi mới tải: tab Network không thấy link file.
  const p: Promise<KetQuaTai> = choKhongCoDevtools()
    .then(() => fetch(url, { credentials: "omit", cache: "no-store" }))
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
  const tt = useSyncExternalStore(dangKy, layTrangThai, layTrangThaiServer);
  const lyDo: "devtools" | "toanManHinh" | "roiTrang" | null = tt.devtools ? "devtools" : !tt.toanManHinh ? "toanManHinh" : tt.roiTrang ? "roiTrang" : null;
  const an = lyDo !== null;
  const noiDung = useRef<HTMLDivElement>(null);

  // Ẩn hình thôi thì tiếng vẫn phát: dừng mọi âm thanh / video trong khung.
  useEffect(() => {
    if (an) noiDung.current?.querySelectorAll<HTMLMediaElement>("audio, video").forEach((m) => m.pause());
  }, [an]);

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
        <div
          onClick={lyDo === "roiTrang" ? boQuaRoiTrang : undefined}
          role="alert"
          className="absolute inset-0 z-50 flex flex-col items-center justify-center rounded-md border bg-background text-center"
        >
          {/* sticky: nội dung cao hơn màn hình thì thông báo vẫn nằm trong tầm nhìn. */}
          <div className="sticky top-4 bottom-4 flex flex-col items-center gap-2 p-4">
            {lyDo === "toanManHinh" ? (
              <>
                <Maximize className="size-6" />
                <p className="font-medium">Bật toàn màn hình để xem nội dung</p>
                <Button size="sm" onClick={batToanManHinh}>
                  <Maximize /> Toàn màn hình
                </Button>
              </>
            ) : (
              <>
                <EyeOff className="size-6" />
                <p className="font-medium">{lyDo === "devtools" ? "Đóng công cụ nhà phát triển để tiếp tục" : "Quay lại để tiếp tục làm bài"}</p>
                <p className="text-sm text-muted-foreground">{lyDo === "devtools" ? "Bài làm của bạn vẫn được giữ." : "Đồng hồ làm bài vẫn chạy."}</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
