import type { Modality, Tool, ToolKind } from "./types";

/**
 * Tên hiển thị của một công cụ. `tool.name` là khoá tự sinh (chỉ dùng làm tên cột file xuất) — KHÔNG bao giờ hiện
 * ra. Có câu hỏi thì dùng câu hỏi, không thì “Phân loại 1”, “Khung 2”… theo thứ tự trong tập nhãn.
 */
export function toolTitle(tools: Tool[] | null | undefined, name: string): string {
  const list = tools ?? [];
  const i = list.findIndex((t) => t.name === name);
  if (i < 0) return "Công cụ";
  const q = list[i].question?.trim();
  return q ? q : `${TOOL_LABEL[list[i].kind]} ${i + 1}`;
}

export type Tone = "default" | "success" | "warning" | "danger" | "info" | "muted";
type Entry = [string, Tone];

function pick(map: Record<string, Entry>, key: string | null | undefined): Entry {
  if (!key) return ["—", "muted"];
  return map[key] ?? [key, "muted"];
}

export const ROLE_LABEL: Record<string, string> = {
  business: "Người thuê",
  labeler: "Người gán nhãn",
  admin: "Quản trị viên",
};

/**
 * Tên một vai trò để hiện. Chia sẻ link là chức năng của mọi tài khoản, không còn là vai trò — nên "sharer" không có trong
 * ROLE_LABEL (bộ lọc, chọn đối tượng thông báo). Tài khoản cũ còn vai trò đó (token vẫn mang) thì hiện như người gán nhãn,
 * không lộ khoá thô.
 */
export const roleLabel = (r: string): string => ROLE_LABEL[r] ?? (r === "sharer" ? ROLE_LABEL.labeler : r);
/** Danh sách tên vai trò của một tài khoản, bỏ trùng (tài khoản cũ labeler + sharer chỉ hiện một "Người gán nhãn"). */
export const roleLabels = (roles: string[]): string[] => Array.from(new Set(roles.map(roleLabel)));

export const MODALITY_LABEL: Record<Modality, string> = {
  image: "Ảnh",
  text: "Văn bản",
  audio: "Âm thanh",
  video: "Video",
  pair: "So sánh cặp",
  list: "Danh sách",
};

export const TOOL_LABEL: Record<ToolKind, string> = {
  classification: "Phân loại",
  freeText: "Câu trả lời mở",
  number: "Số / thang điểm",
  bbox: "Khung chữ nhật",
  polygon: "Đa giác",
  keypoint: "Điểm mốc",
  polyline: "Đường gấp khúc",
  mask: "Mặt nạ (cọ tô)",
  span: "Đoạn văn bản (NER)",
  transcription: "Chép lại nội dung",
  temporalSegment: "Đoạn thời gian",
  track: "Theo dõi đối tượng",
  pairwise: "So sánh cặp",
  ranking: "Xếp hạng",
};

/** Công cụ dùng được với loại dữ liệu nào (mục 4.4). */
export const TOOLS_BY_MODALITY: Record<Modality, ToolKind[]> = {
  image: ["classification", "freeText", "number", "bbox", "polygon", "keypoint", "polyline", "mask", "transcription"],
  text: ["classification", "freeText", "number", "span"],
  audio: ["classification", "freeText", "number", "transcription", "temporalSegment"],
  video: ["classification", "freeText", "number", "transcription", "temporalSegment", "track"],
  pair: ["classification", "freeText", "number", "pairwise"],
  list: ["classification", "freeText", "number", "ranking"],
};

/** Dạng gán nhãn của dự án (mỗi loại công cụ một lần), vd "Phân loại · Khung chữ nhật". */
/** Lý do bộ gợi ý đưa thẻ lên (feed reco-svc, kiến trúc 3.39). */
export const FEED_REASON_LABEL: Record<string, string> = {
  kiem_tot: "Kiếm tốt",
  hop_so_thich: "Hợp với việc bạn hay làm",
  hay_dat: "Bạn hay đạt dạng này",
  lam_nhanh: "Làm nhanh",
  moi: "Mới mở",
  kham_pha: "Thử loại mới",
};

/** Lý do không cho bật câu xem trước (GET /projects/{id}/preview-samples). */
export const PREVIEW_BLOCK_REASON: Record<string, string> = {
  xem_truoc_khi_co_nda: "Dự án có NDA nên không cho xem trước câu.",
  xem_truoc_noi_dung_nhay_cam: "Dự án có nội dung nhạy cảm nên không cho xem trước câu.",
  xem_truoc_du_an_rieng_tu: "Dự án riêng tư không hiện ở chợ nên không cần câu xem trước.",
};

export function toolKindsText(kinds: ToolKind[] | null | undefined): string {
  return (kinds ?? []).map((k) => TOOL_LABEL[k] ?? k).join(" · ");
}

export const LIST_TOOLS: ToolKind[] = ["bbox", "polygon", "keypoint", "polyline", "mask", "span", "temporalSegment", "track"];
export const CLASS_TOOLS: ToolKind[] = ["classification", ...LIST_TOOLS];
export const NO_CLASS_TOOLS: ToolKind[] = ["transcription", "freeText", "number", "pairwise", "ranking"];

export const PROJECT_STATUS: Record<string, Entry> = {
  draft: ["Nháp", "muted"],
  pendingEscrow: ["Đang ký quỹ", "info"],
  pendingApproval: ["Chờ admin duyệt", "warning"],
  running: ["Đang chạy", "success"],
  paused: ["Tạm dừng", "warning"],
  grading: ["Đang chấm", "info"],
  completed: ["Hoàn thành", "info"],
  cancelled: ["Đã huỷ", "danger"],
};
export const projectStatus = (s: string | null | undefined) => pick(PROJECT_STATUS, s);

export const VISIBILITY_LABEL: Record<string, string> = {
  public: "Công khai",
  approval: "Cần duyệt đơn",
  private: "Riêng tư",
};

export const ANNOTATION_STATUS: Record<string, Entry> = {
  submitted: ["Chờ chấm", "warning"],
  accepted: ["Vào kết quả", "success"],
  excluded: ["Bị loại (bài trượt)", "danger"],
};
export const annotationStatus = (s: string | null | undefined) => pick(ANNOTATION_STATUS, s);

export const ATTEMPT_STATE: Record<string, Entry> = {
  inProgress: ["Đang làm", "info"],
  submitted: ["Đã nộp", "warning"],
  expired: ["Hết giờ", "muted"],
  cancelled: ["Đã huỷ", "muted"],
  voidedByOwner: ["Bị huỷ do chủ dự án chặn", "danger"],
};
export const attemptState = (s: string | null | undefined) => pick(ATTEMPT_STATE, s);

/** Giai đoạn của dự án ở task-svc (thu bài → chấm → chốt). */
export const PROJECT_PHASE: Record<string, Entry> = {
  open: ["Đang nhận bài", "success"],
  finished: ["Đã đóng thu bài — đang chấm", "info"],
  settled: ["Đã chốt kết quả", "muted"],
};
export const projectPhase = (s: string | null | undefined) => pick(PROJECT_PHASE, s);
/** Đã đóng thu bài nhưng còn chờ phân tích câu trả lời mở (kiến trúc 3.19). */
export const PHASE_ANALYZING: Entry = ["Đang phân tích câu trả lời mở", "info"];
export const phaseOf = (s: string | null | undefined, freeText: boolean) =>
  s === "finished" && freeText ? PHASE_ANALYZING : projectPhase(s);

export const FINISH_REASON: Record<string, string> = {
  het_han: "hết hạn chót",
  ket_thuc_som: "chủ dự án kết thúc sớm",
};

export const DEPOSIT_STATUS: Record<string, Entry> = {
  pending: ["Chờ thanh toán", "warning"],
  awaitingApproval: ["Chờ đối chiếu", "info"],
  succeeded: ["Thành công", "success"],
  failed: ["Thất bại", "danger"],
  rejected: ["Bị từ chối", "danger"],
};
/**
 * Lệnh quá hạn không có trạng thái riêng: backend đóng lệnh là "failed" kèm mã lỗi `het_han`.
 * Vì vậy "Hết hạn" chỉ là nhãn hiển thị theo mã lỗi — KHÔNG đưa vào DEPOSIT_STATUS (đó là danh sách bộ lọc, mỗi khoá phải là trạng thái backend nhận).
 */
const DEPOSIT_EXPIRED: Entry = ["Hết hạn", "muted"];
export const depositStatus = (s: string | null | undefined, failureCode?: string | null): Entry =>
  s === "failed" && failureCode === "het_han" ? DEPOSIT_EXPIRED : pick(DEPOSIT_STATUS, s);

export const WITHDRAWAL_STATE: Record<string, Entry> = {
  pendingApproval: ["Đang chờ duyệt", "warning"],
  requested: ["Đang chuyển", "info"],
  completed: ["Đã chuyển", "success"],
  failed: ["Thất bại", "danger"],
  rejected: ["Bị từ chối", "danger"],
};
export const withdrawalState = (s: string | null | undefined) => pick(WITHDRAWAL_STATE, s);

/** Lenh chi tien rut (admin chuyen khoan bang tay). */
export const PAYOUT_STATUS: Record<string, Entry> = {
  requested: ["Chờ chuyển khoản", "warning"],
  succeeded: ["Đã chuyển", "success"],
  failed: ["Không chuyển được", "danger"],
};
export const payoutStatus = (s: string | null | undefined) => pick(PAYOUT_STATUS, s);

export const VERIFY_STATUS: Record<string, Entry> = {
  draft: ["Chưa nộp", "muted"],
  submitted: ["Chờ duyệt", "warning"],
  verified: ["Đã xác minh", "success"],
  rejected: ["Bị từ chối", "danger"],
};
export const verifyStatus = (s: string | null | undefined) => pick(VERIFY_STATUS, s);

/**
 * Cột "Danh tính" của admin. Chưa có hồ sơ giấy tờ (null) thì nói rõ vì sao: người thuê phải xác minh nên là "chưa gửi";
 * tài khoản chỉ làm gán nhãn không bắt buộc nên là "không cần". Có hồ sơ thì dùng nhãn trạng thái sẵn có.
 */
export function identityState(status: string | null | undefined, roles: string[]): Entry {
  if (status) return verifyStatus(status);
  if (roles.includes("business")) return ["Chưa gửi giấy tờ", "muted"];
  if (roles.length > 0 && roles.every((r) => r === "labeler" || r === "sharer")) return ["Không cần", "muted"];
  return verifyStatus(status);
}

/** Tiến trình nạp của một mẫu (sau khi file đã lên kho). "processing" gồm cả tải file từ nguồn ngoài. */
export const INGEST_STATE: Record<string, Entry> = {
  queued: ["Chờ xử lý", "warning"],
  processing: ["Đang xử lý file", "info"],
  ready: ["Đã xử lý", "success"],
  failed: ["Lỗi", "danger"],
};
export const ingestState = (s: string | null | undefined) => pick(INGEST_STATE, s);

export const LINK_STATUS: Record<string, Entry> = {
  pendingScan: ["Đang kiểm tra", "warning"],
  active: ["Đang chạy", "success"],
  blocked: ["Bị chặn", "danger"],
  disabled: ["Đã tắt", "muted"],
};
export const linkStatus = (s: string | null | undefined) => pick(LINK_STATUS, s);

export const GENERIC_STATUS: Record<string, Entry> = {
  pending: ["Đang chờ", "warning"],
  waiting: ["Chờ ký quỹ", "info"],
  approved: ["Đã duyệt", "success"],
  rejected: ["Từ chối", "danger"],
  cancelled: ["Đã huỷ", "muted"],
  resolved: ["Đã xử lý", "success"],
  accepted: ["Đã chấp nhận", "success"],
  declined: ["Đã từ chối", "muted"],
  revoked: ["Đã thu hồi", "muted"],
  expired: ["Hết hạn", "muted"],
  exhausted: ["Hết lượt", "muted"],
  active: ["Hoạt động", "success"],
  blocked: ["Bị khoá", "danger"],
  open: ["Đang mở", "warning"],
  dismissed: ["Bỏ qua", "muted"],
  confirmed: ["Xác nhận", "danger"],
  excluded: ["Đã loại", "danger"],
  draft: ["Nháp", "muted"],
  submitted: ["Chờ duyệt", "warning"],
  verified: ["Đã xác minh", "success"],
};
export const genericStatus = (s: string | null | undefined) => pick(GENERIC_STATUS, s);

/** Mã thiếu ở checklist publish (mục 4.8). */
export const READINESS_LABEL: Record<string, string> = {
  chua_co_tap_nhan: "Chưa có cách trả lời (công cụ gán nhãn)",
  chua_co_cau_hoi: "Còn công cụ chưa có câu hỏi (tab Cấu hình → Công cụ gán nhãn)",
  chua_cau_hinh_gia: "Chưa cấu hình tiền thưởng / số suất",
  chua_co_du_lieu: "Chưa có dữ liệu",
  du_lieu_dang_xu_ly: "Dữ liệu đang xử lý",
  deadline_da_qua: "Hạn chót đã qua",
  han_chot_qua_xa: "Hạn chót xa hơn mức tối đa cho phép — đặt lại hạn chót ở tab Cấu hình",
  thieu_cau_hoi_vang_cho_test: "Thiếu câu vàng cho bài test đầu vào",
  thuong_duoi_toi_thieu: "Tiền thưởng mỗi suất dưới mức tối thiểu",
  so_suat_khong_hop_le: "Số suất nằm ngoài giới hạn",
  qua_nhieu_cau: "Quá nhiều câu hỏi cho một bài",
  chua_cau_hinh_cong_link: "Cổng link chưa có đơn giá / ngân sách",
  cong_cu_khong_hop_cong_link: "Có công cụ không dùng được trên cổng link",
  thieu_cau_vang_cong_link: "Cổng link cần câu vàng kiểm tra chất lượng",
};

/** Cảnh báo ở checklist (không chặn publish). */
export const READINESS_WARNING: Record<string, string> = {
  cham_cau_tra_loi_mo_lau:
    "Có câu trả lời mở: khi dự án kết thúc, việc xử lý và trả công cho người làm sẽ lâu hơn các dạng khác.",
};

export const REPORT_REASON: Record<string, string> = {
  broken: "Câu hỏng / không mở được",
  inappropriate: "Nội dung không phù hợp",
  unclear: "Không rõ cách gán",
  other: "Lý do khác",
};

export const HISTORY_ACTION: Record<string, string> = {
  submitted: "Nộp trong bài",
  accepted: "Vào kết quả (bài đạt)",
  excluded: "Bị loại (bài trượt)",
};

export const FRAUD_TYPE: Record<string, string> = {
  qua_nhanh: "Làm quá nhanh",
  /** Luật cũ đã bỏ (kiến trúc 3.45) — chỉ còn để hiện hồ sơ đã xử lý trước đây. */
  mot_nhan_lien_tuc: "Chọn một lớp liên tục (luật cũ, đã bỏ)",
  chung_ip: "Nhiều tài khoản chung IP",
  chung_thiet_bi: "Nhiều tài khoản chung thiết bị",
};

export const GATE_OUTCOME: Record<string, string> = {
  tinhTien: "Tính tiền",
  truotCauVang: "Trượt câu vàng",
  trungIp: "Trùng IP",
  tuVuot: "Tự vượt link của mình",
  hetNganSach: "Hết ngân sách",
  khongCoCauHoi: "Không có câu hỏi",
};

export const EARNING_KIND: Record<string, string> = {
  projectReward: "Thưởng bài đạt",
  annotation: "Gán nhãn (cũ)",
  gateClick: "Cổng link",
  referral: "Giới thiệu",
};

export const PROVIDER_LABEL: Record<string, string> = {
  vnpay: "VNPay",
  momo: "MoMo",
  zalopay: "ZaloPay",
  manual_transfer: "Chuyển khoản ngân hàng",
};

export const MEMBER_ROLE: Record<string, string> = { owner: "Chủ dự án", labeler: "Người gán nhãn", reviewer: "Người duyệt" };
