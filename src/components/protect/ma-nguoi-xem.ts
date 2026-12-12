/** Hàm thuần của khung bảo vệ (C24) — tách riêng để kiểm thử giao diện gọi được, không phụ thuộc React / trình duyệt. */

/** Mã người xem của khách trang vượt link: 8 ký tự CUỐI của sessionId, bỏ gạch, chữ hoa (UUID v7 — 8 ký tự đầu là thời gian nên trùng). */
export function viewerCodeCuaKhach(sessionId: string): string {
  return sessionId.replace(/-/g, "").slice(-8).toUpperCase();
}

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
