"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Capability, Project, ProjectCanKey, Readiness } from "@/lib/types";

/** Readiness đang chờ file xử lý xong (nạp mẫu hoặc chuẩn bị video) — các chỗ hiển thị readiness hỏi lại định kỳ tới khi xong. */
export function isProcessingData(r: Readiness | undefined): boolean {
  return Boolean(r) && (r!.missing.includes("du_lieu_dang_xu_ly") || r!.missing.includes("video_dang_chuan_bi") || r!.videoPreparingCount > 0);
}

/** refetchInterval cho query readiness: 2,5 giây khi còn file đang xử lý, ngoài ra không hỏi lại. */
export function readinessRefetch(q: { state: { data: Readiness | undefined } }): number | false {
  return isProcessingData(q.state.data) ? 2500 : false;
}

export function useProject(id: string) {
  return useQuery({ queryKey: ["project", id], queryFn: () => api<Project>(`/projects/${id}`), enabled: Boolean(id) });
}

/**
 * Ghi dự án vừa trả về sau một thao tác. Phản hồi thao tác không kèm khối `can` → giữ `can` cũ cho khỏi nháy giao diện,
 * rồi đọc lại chi tiết để có cờ mới (trạng thái có thể vừa đổi).
 */
export function useSetProject(id: string) {
  const qc = useQueryClient();
  return (p: Project) => {
    const cu = qc.getQueryData<Project>(["project", id]);
    qc.setQueryData(["project", id], { ...p, can: p.can ?? cu?.can ?? null });
    void qc.invalidateQueries({ queryKey: ["project", id] });
    void qc.invalidateQueries({ queryKey: ["readiness", id] });
  };
}

/**
 * Cờ thao tác của chủ dự án. Không có khối `can` (người xem không phải chủ) → coi như không được.
 * Giao diện KHÔNG tự suy luật từ trạng thái: chỉ đọc cờ dịch vụ trả.
 */
export function can(p: Project, key: ProjectCanKey): Capability {
  return p.can?.[key] ?? { allowed: false, code: null, reason: null };
}
