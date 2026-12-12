"use client";

import type { TourStep } from "@/components/tutorial/spotlight-tour";

/**
 * Tour trang cấu hình cho người TẠO dự án (như phần giới thiệu giao diện trong game): mỗi điểm dừng là một vùng
 * `data-tour`, nói rõ thông số làm gì với dự án và labeler thấy ở đâu. Chi tiết từng ô xem ở biểu tượng ⓘ.
 */
export const CREATOR_TOUR: TourStep[] = [
  {
    target: "cfg-checklist",
    title: "Còn thiếu gì để đăng",
    body: "Làm hết các mục đỏ thì nút Đăng sáng lên.",
  },
  {
    target: "cfg-xem-truoc",
    title: "Xem như labeler",
    body: "Xem thẻ dự án và gán thử một câu — nên mở sau mỗi lần đổi câu hỏi hay công cụ.",
  },
  {
    target: "cfg-thong-tin",
    title: "Thông tin dự án",
    body: "Đặt tên, mô tả và chọn ai được tham gia: công khai, cần duyệt hoặc riêng tư.",
  },
  {
    target: "cfg-cong-cu",
    title: "Công cụ gán nhãn — mỗi công cụ một câu hỏi",
    body: "Chọn công cụ trả lời và viết câu hỏi riêng cho từng công cụ, vd “Khoanh tất cả xe trong ảnh”.",
  },
  {
    target: "cfg-gia",
    title: "Tiền thưởng và số suất",
    body: "Thưởng × số suất (cộng phí nền tảng) được giữ ký quỹ lúc đăng.",
  },
  {
    target: "cfg-kenh",
    title: "Kênh thu thập",
    body: "Bật chợ dự án và / hoặc cổng vượt link (trả theo nhãn từ ngân sách riêng).",
  },
  {
    target: "cfg-dieu-kien",
    title: "Điều kiện tham gia",
    body: "Đặt cấp độ, uy tín, xác minh và bài test tối thiểu. Điều kiện càng cao thì càng ít người thấy dự án.",
  },
  {
    target: "cfg-bao-ve",
    title: "Bảo vệ nội dung & NDA",
    body: "Bật cảnh báo nội dung nhạy cảm hoặc thoả thuận bảo mật (NDA) nếu cần.",
  },
  {
    target: "du-an-tabs",
    title: "Bước tiếp theo",
    body: "Nạp câu ở tab Dữ liệu, thêm câu kiểm tra ở tab Câu vàng, rồi đăng.",
  },
];
