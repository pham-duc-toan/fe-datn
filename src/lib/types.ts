/* Kiểu dữ liệu theo DTO của backend (camelCase, enum là chuỗi camelCase). */

export type Role = "business" | "labeler" | "admin";
export type Modality = "image" | "text" | "audio" | "video" | "pair" | "list";
export type Paged<T> = { items: T[]; page: number; pageSize: number; total: number };
export type Json = Record<string, unknown>;

export type Me = { userId: string; email: string | null; roles: Role[]; name: string | null };

export type Profile = {
  userId: string;
  email: string;
  username: string;
  emailVerified: boolean;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  roles: Role[];
  createdAt: string;
};

export type Badge = { code: string; name: string; awardedAt: string };
export type LevelInfo = {
  level: number;
  approvedCount: number;
  reputation: number | null;
  nextLevel: { level: number; minApproved: number; minReputation: number } | null;
  badges: Badge[];
};
export type PublicProfile = { userId: string; username: string; displayName: string; avatarUrl: string | null; level: number; badges: Badge[] };

export type TokenResponse = { accessToken: string; refreshToken: string; tokenType: string; expiresIn: number };
export type TwoFactorChallenge = { twoFactorRequired: true; challengeToken: string; expiresIn: number };

/* ---------- Tập nhãn ---------- */

export type ToolKind =
  | "classification" | "freeText" | "number" | "bbox" | "polygon" | "keypoint" | "polyline" | "mask"
  | "span" | "transcription" | "temporalSegment" | "track" | "pairwise" | "ranking";

export type AttributeDef = {
  name: string;
  type: "choice" | "boolean" | "text" | "number";
  required?: boolean;
  options?: string[];
  maxLength?: number;
};

export type Tool = {
  name: string;
  kind: ToolKind;
  classes?: string[];
  allowMultiple?: boolean;
  required?: boolean;
  minItems?: number;
  maxItems?: number;
  maxLength?: number;
  allowTie?: boolean;
  attributes?: AttributeDef[];
  min?: number | null;
  max?: number | null;
  integer?: boolean;
  rotatable?: boolean;
  /**
   * Câu hỏi của công cụ (≤ 300 ký tự) — labeler thấy ngay trên công cụ. Bắt buộc trước khi publish (lưu nháp được khi
   * còn thiếu); thay câu hỏi chung + dòng nhắc `hint` đã bỏ (kiến trúc 3.35).
   */
  question?: string;
};

/**
 * Tập nhãn. Không có câu hỏi chung: mỗi công cụ một câu hỏi (`tools[].question`). Mẫu có thể thêm ngữ cảnh riêng
 * (`Sample.question`, tuỳ chọn) hiện ở đầu câu. Hướng dẫn Markdown của dự án đã bỏ.
 */
export type LabelSchema = { modality: Modality; segmentSeconds?: number | null; tools: Tool[] };

/** Công cụ chưa có câu hỏi (rỗng / toàn khoảng trắng) — backend chặn publish (`chua_co_cau_hoi`). */
export const toolsMissingQuestion = (s: LabelSchema | null | undefined): Tool[] => (s?.tools ?? []).filter((t) => !t.question?.trim());

/** Dữ liệu nhãn: khoá = tên công cụ. */
export type LabelData = Record<string, unknown>;
export type LabelPayload = { taskType: string; schemaVersion: number; data: LabelData };

export type SampleMeta = {
  width?: number;
  height?: number;
  durationSec?: number;
  segmentStart?: number;
  segmentEnd?: number;
  sourceDurationSec?: number;
  length?: number;
  itemCount?: number;
  fps?: number;
};

/** Nội dung mẫu không phải file. Câu hỏi KHÔNG nằm ở đây mà ở `question` của từng công cụ (tập nhãn) và ngữ cảnh `question` của mẫu. */
export type SampleContent = { text?: string; a?: string; b?: string; items?: string[] };

/* ---------- Dự án ---------- */

export type ProjectStatus = "draft" | "pendingEscrow" | "pendingApproval" | "running" | "paused" | "grading" | "completed" | "cancelled";
export type ReturnedBy = "admin_rejected" | "owner_withdrew" | "approval_expired" | "escrow_rejected";
export type Visibility = "public" | "approval" | "private";

export type Project = {
  id: string;
  name: string;
  description: string;
  modality: Modality;
  status: ProjectStatus;
  visibility: Visibility;
  labelSchema: LabelSchema | null;
  /** Tiền thưởng cho MỘT bài đạt (dự án làm trung tâm — không tính theo nhãn). */
  rewardVnd: number;
  /** Số suất: tối đa bao nhiêu bài đạt được thưởng. */
  slots: number;
  /** Ngưỡng t (%): tỉ lệ câu giống đa số tối thiểu để đạt. */
  passThresholdPercent: number;
  /** Lấp suất còn trống bằng bài giống đa số nhất, từ mức % này. null = không lấp. */
  fillSlotsMinPercent?: number | null;
  /** Số câu thật (không tính câu vàng). */
  questionCount: number;
  toolKinds: ToolKind[];
  gateUnitPriceVnd: number;
  gateBudgetVnd: number;
  finishRequestedAt: string | null;
  gradingStartedAt: string | null;
  closedAt: string | null;
  deadline: string | null;
  allowProfessional: boolean;
  allowLinkGateway: boolean;
  minLevel: number | null;
  minReputation: number | null;
  requireEntranceTest: boolean;
  entranceQuestionCount: number;
  entrancePassPercent: number;
  publishedAt: string | null;
  sensitiveContent: boolean;
  contentWarning: string | null;
  ndaRequired: boolean;
  ndaVersion: number;
  requireVerifiedIdentity: boolean;
  consentRequired: boolean;
  /** Mã lý do không được hiện mẫu xem trước (NDA / nhạy cảm / riêng tư); null = được. Dự án nào được phép cũng luôn có 1 mẫu. */
  previewBlockedReason: string | null;
  domains: string[];
  languages: string[];
  deleteFilesAfterClose: boolean;
  filesPurgedAt: string | null;
  /** Chỉ admin: lúc người thuê đã xoá dự án đã kết thúc khỏi tài khoản của họ (dữ liệu vẫn giữ). */
  hiddenByOwnerAt?: string | null;
  isOwner: boolean;
  ownerId: string | null;
  escrowVnd: number | null;
  platformFeePercent: number | null;
  statusReason: string | null;
  /** Vì sao dự án về Nháp (xoá khi đăng lại); chỉ chủ dự án thấy. */
  returnedBy?: ReturnedBy | null;
  /** Lần gửi duyệt (0 = chưa đăng lần nào). */
  submissionRound?: number;
  createdAt: string | null;
  updatedAt: string | null;
  /** Chủ dự án được làm gì lúc này — dịch vụ tính bằng chính luật chặn lệnh; chỉ có ở GET /projects/{id} của chủ dự án. */
  can?: ProjectCan | null;
};

/** Một thao tác: được làm không; không thì kèm câu giải thích cho người dùng. */
export type Capability = { allowed: boolean; code: string | null; reason: string | null };

export type ProjectCanKey =
  | "editInfo"
  | "editSchema"
  | "editPricing"
  | "editChannels"
  | "editEligibility"
  | "editProtection"
  | "upload"
  | "editGold"
  | "publish"
  | "editTags"
  | "editRetention"
  | "pause"
  | "resume"
  | "finishEarly"
  | "cancel"
  | "withdrawSubmission"
  | "delete"
  | "addMembers"
  | "blockMember";

export type ProjectCan = Record<ProjectCanKey, Capability>;

export type ProjectListItem = {
  id: string;
  name: string;
  modality: Modality;
  status: ProjectStatus;
  visibility: Visibility;
  rewardVnd: number;
  slots: number;
  passThresholdPercent: number;
  questionCount: number;
  toolKinds: ToolKind[];
  deadline: string | null;
  requireEntranceTest: boolean;
  isOwner: boolean;
  sensitiveContent: boolean;
  consentRequired: boolean;
  requireVerifiedIdentity: boolean;
  domains: string[];
  languages: string[];
};

export type ProjectLimits = {
  minSlots: number;
  maxSlots: number;
  /** Hạn chót xa nhất tính từ hôm nay (ngày, setting project.max_duration_days); 0 = không giới hạn. */
  maxDurationDays: number;
  maxQuestions: number;
  minRewardVnd: number;
};

export type Readiness = {
  ready: boolean;
  missing: string[];
  /** Tên khoá các công cụ chưa có câu hỏi (đi kèm `chua_co_cau_hoi`). */
  toolsMissingQuestion: string[];
  warnings: string[];
  sampleCount: number;
  questionCount: number;
  qualityGoldCount: number;
  entranceGoldCount: number;
  platformFeePercent: number;
  /** Đơn giá mỗi nhãn khách vãng lai (cổng link) — do ADMIN đặt, người thuê chỉ được thông báo. */
  gateUnitPriceVnd: number;
  /** Số câu khách vãng lai phải giải mỗi lượt vượt link (câu vàng + câu thật) — lấy từ setting của admin. */
  gateQuestionsPerSession: number;
  platformFeePerPassVnd: number;
  estimatedCostVnd: number;
  limits: ProjectLimits;
};

/** Tiến trình nạp của MỘT mẫu: xếp hàng → đang xử lý (tải / đọc file) → sẵn sàng | lỗi. Chỉ mẫu "ready" vào bài làm. */
export type IngestState = "queued" | "processing" | "ready" | "failed";

/** GET /projects/{id}/samples/status — đếm mẫu theo tiến trình nạp. */
export type IngestStatus = {
  queued: number;
  processing: number;
  ready: number;
  failed: number;
  /** Tổng số file đã bỏ qua vì trùng nội dung với câu đã có (không tính là lỗi). */
  skippedDuplicates?: number;
  /** File ZIP ảnh của dự án (mới nhất trước) — giải nén chạy nền; đang chờ / đang giải nén thì chưa publish được. */
  zipImports: ZipImport[];
};

/** Một file ZIP ảnh: upload thẳng lên kho, hệ thống giải nén nền (POST /projects/{id}/samples/zip {key}). */
export type ZipImport = {
  id: string;
  name: string;
  sizeBytes: number;
  status: "queued" | "processing" | "done" | "failed";
  /** Số file trong ZIP đã đọc (tăng dần khi đang giải nén). */
  processed: number;
  /** Số ảnh hợp lệ thành mẫu (khi done). */
  ready: number;
  /** Số file bỏ qua: không phải ảnh, quá lớn, trùng nội dung (khi done). */
  skipped: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
};

/** Một lần tạo file kết quả (POST /annotations/projects/{id}/exports) — tạo nền, xong thì tải qua downloadPath. */
export type ExportJob = {
  id: string;
  projectId: string;
  format: string;
  status: "queued" | "processing" | "ready" | "failed";
  fileName: string | null;
  sizeBytes: number | null;
  sampleCount: number | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  downloadPath: string | null;
};

/** Kết quả một lần gửi dữ liệu (dòng JSON / nhập nguồn ngoài / ZIP). */
export type IngestResult = {
  received: number;
  ready: number;
  queued: number;
  skipped: number;
  errors: string[];
  /** Mẫu đã tạo (không có với ZIP): vị trí dòng / file trong request + mã mẫu để theo dõi từng file. */
  accepted: { index: number; sampleId: string; name: string }[];
};

export type Sample = {
  id: string;
  modality: Modality;
  originalName: string;
  sizeBytes: number | null;
  fileUrl: string | null;
  content: SampleContent | null;
  /** Ngữ cảnh / câu hỏi RIÊNG của mẫu (tuỳ chọn), hiện ở đầu câu. null = không có — labeler chỉ thấy câu hỏi của từng công cụ. */
  question: string | null;
  metadata: SampleMeta;
  ingestState: IngestState;
  /** Lý do khi ingestState = failed. */
  ingestError?: string | null;
};

export type GoldItem = { id: string; sampleId: string; expectedPayload: LabelPayload; purpose: "entranceTest" | "qualityCheck" };

export type Member = { userId: string; role: "owner" | "labeler" | "reviewer"; state: "active" | "blocked"; joinedAt: string };

export type InviteCode = {
  id: string;
  projectId: string;
  code: string;
  note: string | null;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string;
  createdAt: string;
  revokedAt: string | null;
  status: "active" | "expired" | "exhausted" | "revoked";
};

export type JoinRequest = {
  id: string;
  projectId: string;
  projectName: string | null;
  userId: string;
  displayName: string | null;
  level: number | null;
  reputation: number | null;
  message: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled" | "expired";
  entranceAttemptId: string | null;
  scorePercent: number | null;
  createdAt: string;
  decidedAt: string | null;
  rejectReason: string | null;
  canRequestAgainAt: string | null;
};

export type Invitation = {
  invitationId: string;
  projectId: string;
  projectName: string;
  email: string | null;
  userId: string | null;
  byEmail: boolean;
  role: "labeler" | "reviewer";
  status: "pending" | "accepted" | "declined" | "revoked" | "expired";
  requiresConsent: boolean;
  createdAt: string;
  expiresAt: string;
};

export type Terms = {
  projectId: string;
  sensitiveContent: boolean;
  contentWarning: string | null;
  ndaRequired: boolean;
  ndaText: string | null;
  ndaVersion: number;
  requireVerifiedIdentity: boolean;
  consentRequired: boolean;
  myConsentValid: boolean;
  myNdaSignedAt: string | null;
  myContentWarningAcceptedAt: string | null;
};

/* ---------- Bài làm (cả dự án) / nhãn ---------- */

export type AttemptQuestion = {
  index: number;
  sampleId: string;
  modality: Modality;
  /** Link file gốc (hết hạn sau 5 phút); video cắt đoạn thì phát đoạn [segmentStart, segmentEnd] của file này. */
  fileUrl: string | null;
  content: SampleContent | null;
  /** Ngữ cảnh / câu hỏi riêng của mẫu (tuỳ chọn). Câu hỏi của từng công cụ nằm trong labelSchema.tools[].question. */
  question: string | null;
  metadata: SampleMeta;
  answer: LabelData | null;
  answeredAt: string | null;
  /** Chỉ câu kiểm tra (câu vàng) của bài ĐÃ CHẤM: đúng / sai (bỏ trống = sai). Không kèm đáp án. null = câu thường / chưa chấm. */
  goldCorrect?: boolean | null;
};

/** Kết quả một câu thường khi xem lại bài (quality, kiến trúc 3.45). */
export type ReviewResult = "match" | "mismatch" | "skipped" | "notCounted";

/** GET /quality/projects/{p}/attempts/{a}/review — tính bằng việc nền; "pending" thì hỏi lại sau vài giây. */
export type AttemptReview =
  | { state: "notGraded" | "archived" | "pending" | "failed" }
  | {
      state: "ready";
      computedAt: string;
      majorityUsed: boolean;
      counts: Record<ReviewResult, number>;
      questions: { sampleId: string; result: ReviewResult; majority: LabelData | null }[];
    };

/** GET /tasks/admin/attempts/{id} — admin xem một bài bất kỳ. */
export type AdminAttempt = { projectName: string; summary: AttemptSummary; attempt: Attempt };

/** voidedByOwner: chủ dự án chặn người làm — bài bị huỷ, không được tính. */
export type AttemptState = "inProgress" | "submitted" | "expired" | "cancelled" | "voidedByOwner";

/** Bài làm đang mở để làm (GET /tasks/attempts/{id}). */
export type Attempt = {
  attemptId: string;
  projectId: string;
  state: AttemptState;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  labelSchema: LabelSchema;
  schemaVersion: number;
  rewardVnd: number;
  passThresholdPercent: number;
  sensitiveContent: boolean;
  questionCount: number;
  answeredCount: number;
  questions: AttemptQuestion[];
};

export type InvalidAnswer = { index: number; sampleId: string; code: string; message: string };
export type SubmitAttemptResponse = { attemptId: string; submittedAt: string; questionCount: number; answeredCount: number; collectionFinished: boolean };

/** Tóm tắt bài làm (danh sách của tôi / của dự án ). */
export type AttemptSummary = {
  attemptId: string;
  projectId: string;
  /** Tên dự án (GET /tasks/me/attempts trả sẵn). null khi dự án không còn xem được với người này. */
  projectName?: string | null;
  /** false = dự án đã chặn người này hoặc không còn: không có link vào dự án / xem lại bài. */
  projectAvailable?: boolean;
  labelerId: string;
  state: AttemptState;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  endedAt: string | null;
  questionCount: number;
  answeredCount: number;
  rewardVnd: number;
  passThresholdPercent: number;
  comparableCount: number | null;
  matchedCount: number | null;
  agreementPercent: number | null;
  goldTotal: number | null;
  goldCorrect: number | null;
  passed: boolean | null;
  finalPassed: boolean | null;
  /** Được trả thưởng (trong n suất — n bài đạt giống đa số nhất). Đạt mà false = không lọt suất thưởng. */
  rewarded?: boolean | null;
  gradedAt: string | null;
};

/** open: đang nhận bài · finished: đã đóng thu bài, chờ chấm · settled: đã chốt. */
export type ProjectPhase = "open" | "finished" | "settled";

export type Slots = {
  projectId: string;
  /** Số suất THƯỞNG: n bài đạt giống đa số nhất được thưởng. Không có số người làm (kiến trúc 3.38). */
  slots: number;
  questionCount: number;
  rewardVnd: number;
  passThresholdPercent: number;
  deadline: string | null;
  phase: ProjectPhase;
  collectionFinishedAt: string | null;
  gradedAt: string | null;
  /** Bài của chính người xem trong dự án (nếu có). */
  mine: AttemptSummary | null;
};

export type AnnotationStatus = "submitted" | "accepted" | "excluded";

/** Một nhãn — khoá (projectId, attemptId, sampleId); trạng thái / thời điểm suy ra từ bài làm. */
export type Annotation = {
  projectId: string;
  sampleId: string;
  source: "professional" | "linkGateway";
  fileUrl: string | null;
  sampleContent: SampleContent | null;
  /** Ngữ cảnh / câu hỏi riêng của mẫu (tuỳ chọn). */
  sampleQuestion: string | null;
  sampleMetadata: SampleMeta;
  labelerId: string | null;
  payload: LabelPayload;
  status: AnnotationStatus;
  /** null với nhãn cổng link (không thuộc bài làm nào). */
  submittedAt: string | null;
  attemptId: string;
  decidedAt: string | null;
};

export type Progress = {
  projectId: string;
  slots: number;
  questionCount: number;
  inProgress: number;
  submitted: number;
  expired: number;
  cancelled: number;
  /** Bài bị huỷ vì chủ dự án chặn người làm (không được tính). */
  voidedByOwner?: number;
  phase: ProjectPhase;
  finishReason: "het_han" | "ket_thuc_som" | null;
  deadline: string | null;
  collectionFinishedAt: string | null;
  gradedAt: string | null;
  settledAt: string | null;
  passedCount: number | null;
  estimatedCompletionAt: string | null;
  frozenAt: string | null;
};

/** Một CÂU bị báo lỗi (GET /tasks/projects/{id}/reports) — gộp mọi lượt báo, không có người báo. */
export type ReportedSample = {
  sampleId: string;
  sampleName: string;
  modality: Modality;
  fileUrl: string | null;
  content: SampleContent | null;
  question: string | null;
  metadata: SampleMeta;
  reportCount: number;
  reasons: { reason: "broken" | "inappropriate" | "unclear" | "other"; count: number }[];
  lastReportedAt: string;
  status: "open" | "dismissed" | "excluded";
};

export type ReportedSamplePage = Paged<ReportedSample> & { totalReports: number };

/* ---------- Tiền ---------- */

export type Balance = { businessAvailableVnd: number; escrowVnd: number; availableVnd: number };
export type Transaction = {
  seq: number;
  type: string;
  reference: string;
  /** Nội dung kèm tên dự án (vd Ký quỹ dự án “X”). */
  description: string;
  projectId: string | null;
  projectName: string | null;
  /** Mã tài khoản sổ cái — chỉ dùng làm key, không hiện ra. */
  accountCode: string;
  counterpartyAccount: string;
  amountVnd: number;
  at: string;
};
export type WithdrawalState = "pendingApproval" | "requested" | "completed" | "failed" | "rejected";
export type Withdrawal = {
  id: string;
  amountVnd: number;
  state: WithdrawalState;
  createdAt: string;
  failureReason: string | null;
  reviewedAt: string | null;
  labelerId?: string;
  bankAccount?: string;
  reviewedBy?: string | null;
};
export type DepositStatus = "pending" | "awaitingApproval" | "succeeded" | "failed" | "rejected";
export type Deposit = {
  intentId: string;
  businessId: string;
  amountVnd: number;
  provider: string;
  status: DepositStatus;
  checkoutUrl: string | null;
  transferCode: string | null;
  bankInfo: string | null;
  transferredAt: string | null;
  rejectReason: string | null;
  failureCode: string | null;
  createdAt: string;
  completedAt: string | null;
};
/* ---------- Link ---------- */

export type LinkStatus = "pendingScan" | "active" | "blocked" | "disabled";
export type ShortLink = {
  id: string;
  code: string;
  /** Chỉ có khi admin tra link theo mã. */
  ownerId?: string;
  shortUrl: string;
  destinationUrl: string;
  domain: string;
  status: LinkStatus;
  statusReason: string | null;
  hasPassword: boolean;
  expiresAt: string | null;
  campaignId: string | null;
  createdAt: string;
};

/* ---------- Thông báo ---------- */

export type Notification = { id: string; type: string; title: string; body: string; link: string | null; createdAt: string; readAt: string | null };


export type IdentityVerification = {
  userId: string;
  status: "draft" | "submitted" | "verified" | "rejected";
  fullName: string;
  dateOfBirth: string | null;
  idNumberLast4: string | null;
  hasFront: boolean;
  hasBack: boolean;
  /** Link xem ảnh đã tải (sống ngắn) — chỉ chính chủ. */
  frontUrl?: string | null;
  backUrl?: string | null;
  adult: boolean;
  rejectReason: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
};

export type Template = {
  id: string;
  code: string;
  name: string;
  description: string;
  modality: Modality;
  labelSchema: LabelSchema | null;
  suggestedUnitPriceVnd: number | null;
  suggestedRedundancy: number | null;
  active: boolean;
  version: number;
  updatedAt: string;
};

/** Thẻ chủ đề (admin quản lý): hồ sơ kỹ năng và dự án lưu MÃ thẻ, gợi ý dự án khớp theo mã. */
export type TagKind = "domain" | "language";
export interface Tag {
  id: string;
  kind: TagKind;
  code: string;
  name: string;
  /** Ẩn: không cho chọn mới, nơi đã gắn vẫn giữ. */
  hidden: boolean;
  /** Mã thẻ đích khi đã gộp; null = chưa gộp. */
  mergedInto: string | null;
  updatedAt: string;
}

/* ---------- Gợi ý dự án — feed của reco-svc (kiến trúc 3.39) ---------- */

/** Một mẫu xem trước trên thẻ (người thuê chọn 1–3 mẫu thật). File qua media-svc là bản dùng chung, không in chữ. */
export type FeedPreview = {
  sampleId: string;
  modality: Modality;
  fileUrl: string | null;
  content: SampleContent | null;
  snippet: string | null;
  question: string | null;
  metadata: SampleMeta;
};

/** Lý do gợi ý (frontend đổi ra chữ). */
export type FeedReason = "kiem_tot" | "hop_so_thich" | "hay_dat" | "lam_nhanh" | "moi" | "kham_pha";

/** Một công cụ + câu hỏi của tập nhãn trên thẻ feed. */
export type FeedTool = { name: string; kind: ToolKind; question: string | null; classes: string[] };

/** Một thẻ feed. KHÔNG có số người đang làm / đã nộp — chỉ số suất, thưởng, hạn chót, thời gian ước tính. */
export type FeedCard = {
  id: string;
  name: string;
  description: string;
  modality: Modality;
  rewardVnd: number;
  slots: number;
  questionCount: number;
  estimatedMinutes: number;
  deadline: string | null;
  toolKinds: ToolKind[];
  domains: string[];
  languages: string[];
  requireEntranceTest: boolean;
  sensitiveContent: boolean;
  consentRequired: boolean;
  requireVerifiedIdentity: boolean;
  isPrivate: boolean;
  isNew: boolean;
  /** Thẻ khám phá (1 / 10 thẻ): dự án mới hoặc loại việc bạn chưa từng làm. */
  explore: boolean;
  /** Vị trí thẻ trong lượt lướt (gửi lại kèm lượt hiện / mở). */
  position: number;
  reasons: FeedReason[];
  /** Người xem đã thích (tim) dự án này. */
  liked: boolean;
  /** Toàn bộ công cụ + câu hỏi (luôn có). */
  tools: FeedTool[];
  /** Tối đa 1 mẫu xem trước hệ thống tự lấy (rỗng khi người thuê tắt / NDA / nhạy cảm / riêng tư). */
  previews: FeedPreview[];
};

/** GET /projects/feed?cursor=&pageSize= */
export type FeedPage = {
  items: FeedCard[];
  /** null = đã hết dự án phù hợp. */
  nextCursor: string | null;
  requestId: string;
  sessionId: string;
};

/** Một nhóm trong bảng lọc tìm kiếm: giá trị + số dự án khớp. */
export type FacetCount = { key: string; count: number };

/** GET /projects/search (kiến trúc 3.62): thẻ cùng dạng feed + tổng + đếm theo nhóm (chỉ trang đầu). */
export type SearchPage = FeedPage & {
  total: number;
  facets: { modality: FacetCount[]; domains: FacetCount[]; languages: FacetCount[]; tools: FacetCount[] } | null;
};

/** GET /projects/search/suggest — tên dự án gợi ý khi đang gõ. */
export type SearchSuggestion = { id: string; name: string };

export type RecoEventKind = "impression" | "open" | "not_interested";

/** "Xem như labeler" bằng dữ liệu thật (GET /projects/{id}/trial) — không ghi gì. */
export type TrialAttempt = {
  projectId: string;
  labelSchema: LabelSchema;
  schemaVersion: number;
  rewardVnd: number;
  passThresholdPercent: number;
  sensitiveContent: boolean;
  realQuestionCount: number;
  questionCount: number;
  /** Mẫu hệ thống lấy làm mẫu xem trước trên thẻ chợ (có trong questions). */
  previewSampleId: string | null;
  questions: AttemptQuestion[];
};

/** POST /projects/{id}/trial/check */
export type TrialCheck = {
  goldTotal: number;
  goldCorrect: number;
  answeredCount: number;
  invalidAnswers: { index: number; sampleId: string; code: string; message: string }[];
  gold: { sampleId: string; answered: boolean; correct: boolean; expected: LabelData }[];
  wouldFailGold: boolean;
};

/** Trợ lý trò chuyện — /assistant/* */
export type TroLyHanhDong = { label: string; href: string };
export type TroLyTin = {
  id: string;
  seq: number;
  sender: "user" | "assistant";
  text: string;
  actions: TroLyHanhDong[];
  createdAt: string;
};
export type TroLyCuoc = { id: string; title: string | null; createdAt: string };
export type TroLyCuocMuc = { id: string; title: string | null; lastMessageAt: string };
export type TroLyDanhSachCuoc = { items: TroLyCuocMuc[]; nextCursor: string | null };
export type TroLyDanhSachTin = { items: TroLyTin[]; hasMore: boolean };
export type TroLyCapHoiDap = { question: TroLyTin; reply: TroLyTin };
