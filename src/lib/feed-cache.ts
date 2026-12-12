import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { FeedPage } from "@/lib/types";

/**
 * Các danh sách thẻ dự án có cờ "đã thích" mà TanStack Query giữ trong bộ nhớ tạm (vài phút):
 * chợ "Dành cho bạn" / "Mới nhất" / "Đã thích" khoá ["feed", order]; tìm kiếm khoá ["search", bộ lọc].
 * Thích / bỏ thích ở một nơi phải sửa cờ ở MỌI danh sách đang giữ dự án đó — nếu không, sang trang khác rồi quay lại sẽ
 * thấy bản cũ (tim lệch, dự án đã bỏ thích lại hiện ở "Đã thích").
 */
export const KHOA_FEED = "feed";
export const KHOA_TIM_KIEM = "search";
const KHOA_DA_THICH = [KHOA_FEED, "liked"];

type DuLieu = InfiniteData<FeedPage, string | null>;

function laDanhSachThe(cu: DuLieu | undefined): cu is DuLieu {
  return cu !== undefined && Array.isArray(cu.pages);
}

function coDuAn(cu: DuLieu | undefined, id: string): boolean {
  return laDanhSachThe(cu) && cu.pages.some((pg) => pg.items.some((c) => c.id === id));
}

/** Đổi cờ `liked` của dự án trong mọi trang. Không có dự án đó (hoặc cờ đã đúng) thì trả nguyên dữ liệu cũ. */
function datCo(cu: DuLieu | undefined, id: string, thich: boolean): DuLieu | undefined {
  if (!laDanhSachThe(cu)) return cu;
  let doi = false;
  const pages = cu.pages.map((pg) => {
    if (!pg.items.some((c) => c.id === id && c.liked !== thich)) return pg;
    doi = true;
    return { ...pg, items: pg.items.map((c) => (c.id === id ? { ...c, liked: thich } : c)) };
  });
  return doi ? { ...cu, pages } : cu;
}

/**
 * Bỏ hẳn dự án khỏi danh sách. Trang nào hết thẻ thì bỏ cả trang (và tham số trang của nó): trang cuối rỗng sẽ làm
 * `getNextPageParam` (items rỗng → hết) tưởng đã hết danh sách dù trang trước còn con trỏ tới trang sau.
 */
function boDuAn(cu: DuLieu, id: string): DuLieu {
  const pages: FeedPage[] = [];
  const pageParams: (string | null)[] = [];
  cu.pages.forEach((pg, i) => {
    const items = pg.items.filter((c) => c.id !== id);
    if (items.length === 0) return;
    pages.push({ ...pg, items });
    pageParams.push(cu.pageParams[i]);
  });
  return { pages, pageParams };
}

/**
 * Gọi SAU KHI máy chủ đã nhận thích (PUT) / bỏ thích (DELETE):
 * - mọi danh sách đang giữ dự án (chợ, mới nhất, tìm kiếm) đổi cờ `liked` — thẻ lấy tim từ đây nên quay lại vẫn đúng;
 * - "Đã thích": bỏ thích thì bỏ hẳn dự án khỏi danh sách đang giữ; thích thì tải lại (chỉ máy chủ biết dự án vào vị trí nào,
 *   danh sách xếp sắp hết hạn trước).
 */
export function dongBoThich(qc: QueryClient, id: string, thich: boolean): void {
  qc.setQueriesData<DuLieu>({ queryKey: [KHOA_FEED] }, (cu) => datCo(cu, id, thich));
  qc.setQueriesData<DuLieu>({ queryKey: [KHOA_TIM_KIEM] }, (cu) => datCo(cu, id, thich));

  if (thich) {
    void qc.invalidateQueries({ queryKey: KHOA_DA_THICH });
    return;
  }

  let hetThe = false;
  qc.setQueriesData<DuLieu>({ queryKey: KHOA_DA_THICH }, (cu) => {
    if (!laDanhSachThe(cu) || !coDuAn(cu, id)) return cu;
    const moi = boDuAn(cu, id);
    if (moi.pages.length === 0) {
      // Bỏ xong là không còn thẻ nào trong phần đã tải — nhưng máy chủ có thể còn dự án đã thích ở phần chưa tải, nên không
      // giữ danh sách rỗng (sẽ báo "chưa có dự án nào" sai): xoá bản đang không dùng, bản đang hiện thì tải lại ngay.
      hetThe = true;
      return cu;
    }
    return moi;
  });
  if (hetThe) {
    qc.removeQueries({ queryKey: KHOA_DA_THICH, type: "inactive" });
    void qc.invalidateQueries({ queryKey: KHOA_DA_THICH, refetchType: "active" });
  } else {
    // Dữ liệu đã đúng ngay; chỉ đánh dấu cũ để lần mở sau tải lại cho khớp máy chủ (không tải ngay giữa lúc đang lướt).
    void qc.invalidateQueries({ queryKey: KHOA_DA_THICH, refetchType: "none" });
  }
}
