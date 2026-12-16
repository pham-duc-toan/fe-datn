/**
 * Trạng thái bảo vệ dùng chung cho CẢ TRANG (C24, kiến trúc 3.73). Một trang có thể có nhiều khung bảo vệ (mỗi câu một
 * khung) nhưng việc dò chỉ chạy MỘT lần: bắt đầu khi khung đầu tiên đăng ký, dừng khi khung cuối cùng gỡ.
 *
 * Trong lúc có khung bảo vệ trên trang:
 * - chặn chuột phải trên TOÀN trang (không còn mục "Kiểm tra"), chặn phím tắt DevTools / xem nguồn / lưu / in;
 * - nội dung chỉ hiện khi trang đang toàn màn hình (nút của trang hoặc F11) — trừ trình duyệt không hỗ trợ toàn màn hình
 *   (Safari trên iPhone), nếu bắt buộc thì người dùng ở đó không bao giờ xem được bài;
 * - dò DevTools bằng ba cách: cửa sổ bị chiếm chỗ (DevTools gắn vào cửa sổ), thời gian in ra console (bắt được cả DevTools
 *   tách cửa sổ riêng), bẫy `debugger`. Hai cách đầu không làm trang dừng nên chạy TRƯỚC: thấy DevTools thì che ngay ở nhịp
 *   này, bẫy `debugger` chỉ chạy khi nội dung đã che (hoặc hai cách kia không thấy gì) — tránh trang bị dừng trong lúc nội
 *   dung còn hiện.
 *
 * Vẫn là lớp răn đe, không phải bảo mật tuyệt đối: tắt JavaScript, trình duyệt khác, chụp bằng điện thoại vẫn qua được.
 */
import { dangToanManHinh, debuggerBiDung, devtoolsDangMo, mucConsole } from "./do-devtools";

export type TrangThaiBaoVe = {
  /** Tab bị ẩn, cửa sổ mất focus, vừa bấm PrintScreen hoặc đang in. */
  roiTrang: boolean;
  devtools: boolean;
  /** Trang đang toàn màn hình (hoặc trình duyệt không hỗ trợ toàn màn hình nên không bắt buộc). */
  toanManHinh: boolean;
};

// Mặc định coi như CHƯA toàn màn hình: nội dung chỉ hiện sau khi đã đo được.
let trangThai: TrangThaiBaoVe = { roiTrang: false, devtools: false, toanManHinh: false };
const TRANG_THAI_SERVER: TrangThaiBaoVe = { roiTrang: false, devtools: false, toanManHinh: false };
const nguoiNghe = new Set<() => void>();
/** Lượt tải file đang chờ DevTools đóng — tách khỏi `nguoiNghe` để không giữ bộ dò chạy khi trang đã gỡ hết khung. */
const choDong = new Set<() => void>();
let dungDo: (() => void) | null = null;

function dat(moi: Partial<TrangThaiBaoVe>): void {
  const tiep: TrangThaiBaoVe = { ...trangThai, ...moi };
  if (tiep.roiTrang === trangThai.roiTrang && tiep.devtools === trangThai.devtools && tiep.toanManHinh === trangThai.toanManHinh) return;
  trangThai = tiep;
  nguoiNghe.forEach((f) => f());
  choDong.forEach((f) => f());
}

export function layTrangThai(): TrangThaiBaoVe {
  return trangThai;
}

export function layTrangThaiServer(): TrangThaiBaoVe {
  return TRANG_THAI_SERVER;
}

/** Đăng ký theo dõi (dùng với useSyncExternalStore). Người đầu tiên bật bộ dò, người cuối cùng tắt. */
export function dangKy(f: () => void): () => void {
  nguoiNghe.add(f);
  if (nguoiNghe.size === 1 && !dungDo) dungDo = batDauDo();
  return () => {
    nguoiNghe.delete(f);
    if (nguoiNghe.size === 0 && dungDo) {
      dungDo();
      dungDo = null;
      trangThai = { roiTrang: false, devtools: false, toanManHinh: false };
      choDong.forEach((f) => f());
    }
  };
}

/** Người dùng bấm vào thông báo "Quay lại để tiếp tục" → hiện lại nội dung. */
export function boQuaRoiTrang(): void {
  dat({ roiTrang: false });
}

/** Trình duyệt cho trang tự bật toàn màn hình không (Safari trên iPhone: không). */
export function hoTroToanManHinh(): boolean {
  return typeof document !== "undefined" && document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === "function";
}

/** Nút "Toàn màn hình": phải gọi trong sự kiện bấm của người dùng. */
export function batToanManHinh(): void {
  if (!hoTroToanManHinh()) return;
  void document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
}

/** Chờ tới khi DevTools đóng — trong lúc DevTools mở không tải file mới (tab Network không thấy link file). */
export function choKhongCoDevtools(): Promise<void> {
  if (!trangThai.devtools) return Promise.resolve();
  return new Promise<void>((xong) => {
    const nghe = () => {
      if (!trangThai.devtools) {
        choDong.delete(nghe);
        xong();
      }
    };
    choDong.add(nghe);
  });
}

const PHIM_CHAN = (e: KeyboardEvent): boolean => {
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === "F12") return true;
  // Ctrl+Shift+I / J / C (Chrome, Edge), K / E (console / network của Firefox).
  if (ctrl && e.shiftKey && (k === "i" || k === "j" || k === "c" || k === "k" || k === "e")) return true;
  if (ctrl && (k === "u" || k === "s" || k === "p")) return true;
  if (e.metaKey && e.altKey && (k === "i" || k === "j" || k === "c" || k === "u")) return true;
  return false;
};

/** Bảng để in ra console khi dò DevTools: 50 dòng × 100 cột. Chỉ tốn công khi DevTools đang mở. */
function taoMauConsole(): Record<string, number>[] {
  const ds: Record<string, number>[] = [];
  for (let i = 0; i < 50; i++) {
    const dong: Record<string, number> = {};
    for (let j = 0; j < 100; j++) dong[String(j)] = j;
    ds.push(dong);
  }
  return ds;
}

function batDauDo(): () => void {
  let cheTam: ReturnType<typeof setTimeout> | null = null;
  const kiemRoiTrang = () => dat({ roiTrang: document.visibilityState === "hidden" || !document.hasFocus() });
  const roi = () => dat({ roiTrang: true });

  const batBuocToanManHinh = hoTroToanManHinh();
  const kiemManHinh = () => {
    if (!batBuocToanManHinh) {
      dat({ toanManHinh: true });
      return;
    }
    dat({
      toanManHinh: dangToanManHinh({
        coPhanTuToanManHinh: document.fullscreenElement !== null,
        displayModeFullscreen: window.matchMedia("(display-mode: fullscreen)").matches,
        outerW: window.outerWidth,
        outerH: window.outerHeight,
        innerW: window.innerWidth,
        innerH: window.innerHeight,
        screenW: window.screen.width,
        screenH: window.screen.height,
      }),
    });
  };

  const phim = (e: KeyboardEvent) => {
    if (PHIM_CHAN(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const phimLen = (e: KeyboardEvent) => {
    if (e.key !== "PrintScreen") return;
    try {
      void navigator.clipboard?.writeText("").catch(() => undefined);
    } catch {
      /* trình duyệt không cho ghi clipboard — vẫn che 2 giây */
    }
    dat({ roiTrang: true });
    if (cheTam) clearTimeout(cheTam);
    cheTam = setTimeout(kiemRoiTrang, 2000);
  };
  const chanMenu = (e: Event) => e.preventDefault();
  const truocIn = () => dat({ roiTrang: true });

  window.addEventListener("blur", roi);
  window.addEventListener("focus", kiemRoiTrang);
  document.addEventListener("visibilitychange", kiemRoiTrang);
  window.addEventListener("keydown", phim, true);
  window.addEventListener("keyup", phimLen, true);
  document.addEventListener("contextmenu", chanMenu, true);
  window.addEventListener("beforeprint", truocIn);
  window.addEventListener("afterprint", kiemRoiTrang);
  window.addEventListener("resize", kiemManHinh);
  document.addEventListener("fullscreenchange", kiemManHinh);

  // Dò DevTools mỗi 500 ms.
  const mau = taoMauConsole();
  const dpr0 = window.devicePixelRatio || 1;
  let nenDoc = Infinity;
  let lienTiep = 0;
  let consoleNghi = 0;
  const kiemDevtools = () => {
    const zoom = (window.devicePixelRatio || 1) / dpr0;
    nenDoc = Math.min(nenDoc, window.outerHeight - window.innerHeight * zoom);
    const lech = devtoolsDangMo({ outerW: window.outerWidth, innerW: window.innerWidth, outerH: window.outerHeight, innerH: window.innerHeight, zoom }, nenDoc);
    lienTiep = lech ? lienTiep + 1 : 0;

    const t1 = performance.now();
    console.table(mau);
    const muc = mucConsole(performance.now() - t1);
    console.clear();

    // Chậm vừa phải phải lặp lại 2 nhịp liền mới tính (một nhịp chậm lẻ có thể do máy đang bận).
    consoleNghi = muc > 0 ? consoleNghi + 1 : 0;
    const thay = lienTiep >= 2 || muc === 2 || consoleNghi >= 2;
    if (thay && !trangThai.devtools) {
      // Che ngay ở nhịp này; bẫy `debugger` để nhịp sau, khi nội dung đã ẩn.
      dat({ devtools: true });
      return;
    }
    // Đang nghi (mới một nhịp): chưa đặt bẫy, chờ nhịp sau xác nhận — đặt bẫy lúc này trang sẽ dừng khi nội dung còn hiện.
    if ((lech || consoleNghi > 0) && !trangThai.devtools) return;
    // `Function` tạo đoạn mã mới mỗi lần: "Never pause here" không bỏ qua được, và bộ nén khi build không xoá mất.
    const t2 = performance.now();
    Function("debugger")();
    const dung = debuggerBiDung(performance.now() - t2);
    dat({ devtools: thay || dung });
  };
  const nhip = setInterval(kiemDevtools, 500);

  kiemRoiTrang();
  kiemManHinh();
  kiemDevtools();

  return () => {
    window.removeEventListener("blur", roi);
    window.removeEventListener("focus", kiemRoiTrang);
    document.removeEventListener("visibilitychange", kiemRoiTrang);
    window.removeEventListener("keydown", phim, true);
    window.removeEventListener("keyup", phimLen, true);
    document.removeEventListener("contextmenu", chanMenu, true);
    window.removeEventListener("beforeprint", truocIn);
    window.removeEventListener("afterprint", kiemRoiTrang);
    window.removeEventListener("resize", kiemManHinh);
    document.removeEventListener("fullscreenchange", kiemManHinh);
    clearInterval(nhip);
    if (cheTam) clearTimeout(cheTam);
  };
}
