/** Hàm thuần của khung bảo vệ (C24) — tách riêng để kiểm thử giao diện gọi được, không phụ thuộc React / trình duyệt. */

/** Số đo cửa sổ để đoán "công cụ nhà phát triển đang mở". `zoom` = devicePixelRatio hiện tại / lúc vào trang. */
export type SoDoCuaSo = { outerW: number; innerW: number; outerH: number; innerH: number; zoom: number };

/** Ngưỡng chênh (px) coi là có khung DevTools gắn vào cửa sổ. */
export const NGUONG_DEVTOOLS = 160;

/**
 * Đoán DevTools đang gắn (dock) vào cửa sổ từ số đo. LỚP PHỤ YẾU: DevTools tách cửa sổ riêng thì không thấy được; zoom
 * trình duyệt làm innerWidth / innerHeight đổi nên nhân lại với `zoom` trước khi so. `nenDoc` = chênh dọc nhỏ nhất đã
 * thấy từ lúc vào trang (thanh địa chỉ, thanh dấu trang vốn đã chiếm chỗ) — chỉ phần vượt nền mới tính.
 */
export function devtoolsDangMo(m: SoDoCuaSo, nenDoc: number): boolean {
  if (m.outerW <= 0 || m.outerH <= 0) return false;
  const chenhNgang = m.outerW - m.innerW * m.zoom;
  const chenhDoc = m.outerH - m.innerH * m.zoom;
  return chenhNgang > NGUONG_DEVTOOLS || chenhDoc - nenDoc > NGUONG_DEVTOOLS;
}

/** Bẫy `debugger`: câu lệnh chỉ dừng khi DevTools mở, nên nếu chạy qua mất lâu (> 100 ms) tức là đang bị dừng. */
export function debuggerBiDung(dtMs: number): boolean {
  return dtMs > 100;
}

/**
 * Dò DevTools qua thời gian `console.table` một bảng 50 × 100: DevTools đóng thì trình duyệt không dựng bảng (đo thật trên
 * Chrome: ≤ 0,1 ms); DevTools mở (gắn vào cửa sổ hay tách riêng, ở tab nào cũng vậy) thì phải dựng cả bảng (44 – 1.400 ms).
 * Trả 2 = chắc chắn (≥ 100 ms), 1 = nghi (≥ 20 ms — có thể chỉ là máy đang bận, cần lặp lại mới tính), 0 = không.
 * Công cụ tự động điều khiển trình duyệt qua giao thức gỡ lỗi (Playwright, Puppeteer) cũng bị tính là DevTools.
 */
export function mucConsole(tTableMs: number): 0 | 1 | 2 {
  if (tTableMs >= 100) return 2;
  if (tTableMs >= 20) return 1;
  return 0;
}

/** Số đo để biết trang có đang toàn màn hình không (nút "Toàn màn hình" của trang, hoặc F11 của trình duyệt). */
export type SoDoManHinh = {
  /** `document.fullscreenElement` khác null (bật bằng nút của trang). */
  coPhanTuToanManHinh: boolean;
  /** `matchMedia("(display-mode: fullscreen)")`. */
  displayModeFullscreen: boolean;
  outerW: number;
  outerH: number;
  innerW: number;
  innerH: number;
  screenW: number;
  screenH: number;
};

/**
 * Toàn màn hình khi: bật bằng nút của trang, hoặc trình duyệt báo display-mode fullscreen, hoặc (F11) cửa sổ phủ kín màn
 * hình và không còn thanh tab / địa chỉ — khi đó tỉ lệ ngoài / trong theo chiều dọc bằng theo chiều ngang (cả hai chỉ còn
 * là mức zoom của trang). Cửa sổ phóng to thường vẫn có thanh tab ~80 px nên tỉ lệ dọc lớn hơn.
 */
export function dangToanManHinh(m: SoDoManHinh): boolean {
  if (m.coPhanTuToanManHinh || m.displayModeFullscreen) return true;
  if (m.innerW <= 0 || m.innerH <= 0 || m.screenW <= 0 || m.screenH <= 0) return false;
  const phuKin = Math.abs(m.outerW - m.screenW) <= 2 && Math.abs(m.outerH - m.screenH) <= 2;
  const khongThanh = Math.abs(m.outerH / m.innerH - m.outerW / m.innerW) < 0.02;
  return phuKin && khongThanh;
}
