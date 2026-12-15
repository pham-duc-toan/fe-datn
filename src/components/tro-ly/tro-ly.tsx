"use client";

import { Suspense, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, MessageCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api, del, post } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import type { TroLyCapHoiDap, TroLyCuoc, TroLyDanhSachCuoc, TroLyDanhSachTin } from "@/lib/types";
import { DanhSachCuoc } from "./danh-sach-cuoc";
import { KhungTin } from "./khung-tin";
import { ONhap } from "./o-nhap";

const KEY_CUOC = ["tro-ly", "cuoc"] as const;
const keyTin = (id: string | null) => ["tro-ly", "tin", id] as const;
const TRANG_TOI_DA = 300;

/** Câu đang gửi: giữ nguyên clientMessageId để "Gửi lại" không tạo câu hỏi trùng. */
type DangGui = { convId: string | null; clientMessageId: string; text: string; page: string; loi: string | null };

/** Trang đang đứng lúc bấm gửi (khung vẫn mở khi chuyển trang nên không dùng giá trị cũ). */
function trangHienTai(): string {
  return (window.location.pathname + window.location.search).slice(0, TRANG_TOI_DA);
}

function TroLyKhung() {
  const qc = useQueryClient();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [mo, setMo] = useState(false);
  const [xemDanhSach, setXemDanhSach] = useState(false);
  const [idCuoc, setIdCuoc] = useState<string | null>(null);
  const [dangGui, setDangGui] = useState<DangGui | null>(null);
  const [dangTaiCu, setDangTaiCu] = useState(false);

  const guiXong = dangGui !== null && dangGui.loi === null;
  const choCuocNay = dangGui !== null && (dangGui.convId === idCuoc || dangGui.convId === null);

  const cuoc = useInfiniteQuery({
    queryKey: KEY_CUOC,
    enabled: mo && xemDanhSach,
    queryFn: ({ pageParam }) => api<TroLyDanhSachCuoc>("/assistant/conversations", { query: { cursor: pageParam ?? undefined, limit: 20 } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const tin = useQuery({
    queryKey: keyTin(idCuoc),
    enabled: mo && idCuoc !== null,
    staleTime: Infinity,
    queryFn: () => api<TroLyDanhSachTin>(`/assistant/conversations/${idCuoc}/messages`, { query: { limit: 30 } }),
  });
  const items = idCuoc ? (tin.data?.items ?? []) : [];

  const trangGoiY = pathname + (search ? `?${search}` : "");
  const canGoiY = mo && !xemDanhSach && !guiXong && (idCuoc === null || (tin.isSuccess && items.length === 0));
  const goiY = useQuery({
    queryKey: ["tro-ly", "goi-y", trangGoiY],
    enabled: canGoiY,
    staleTime: 5 * 60_000,
    queryFn: () => api<{ items: string[] }>("/assistant/suggestions", { query: { page: trangGoiY.slice(0, TRANG_TOI_DA) } }),
  });

  const guiTin = async (g: DangGui) => {
    setDangGui({ ...g, loi: null });
    let convId = g.convId;
    try {
      if (convId === null) {
        const moi = await post<TroLyCuoc>("/assistant/conversations");
        convId = moi.id;
        qc.setQueryData<TroLyDanhSachTin>(keyTin(convId), { items: [], hasMore: false });
        setIdCuoc(convId);
        g = { ...g, convId };
        setDangGui(g);
      }
      const kq = await post<TroLyCapHoiDap>(`/assistant/conversations/${convId}/messages`, {
        clientMessageId: g.clientMessageId,
        text: g.text,
        page: g.page,
      });
      const id = convId;
      qc.setQueryData<TroLyDanhSachTin>(keyTin(id), (cu) => {
        if (!cu) return cu;
        const daCo = new Set(cu.items.map((t) => t.seq));
        return { ...cu, items: [...cu.items, ...[kq.question, kq.reply].filter((t) => !daCo.has(t.seq))] };
      });
      void qc.invalidateQueries({ queryKey: keyTin(id), refetchType: "none" });
      void qc.invalidateQueries({ queryKey: KEY_CUOC });
      setDangGui((cur) => (cur && cur.clientMessageId === g.clientMessageId ? null : cur));
    } catch (e) {
      setDangGui((cur) => (cur && cur.clientMessageId === g.clientMessageId ? { ...g, loi: errorMessage(e) } : cur));
    }
  };

  const guiMoi = (text: string) => {
    void guiTin({ convId: idCuoc, clientMessageId: crypto.randomUUID(), text, page: trangHienTai(), loi: null });
  };

  const taiCu = async () => {
    if (!idCuoc || items.length === 0 || dangTaiCu) return;
    const id = idCuoc;
    setDangTaiCu(true);
    try {
      const them = await api<TroLyDanhSachTin>(`/assistant/conversations/${id}/messages`, { query: { beforeSeq: items[0].seq, limit: 30 } });
      qc.setQueryData<TroLyDanhSachTin>(keyTin(id), (cu) => {
        if (!cu) return cu;
        const daCo = new Set(cu.items.map((t) => t.seq));
        return { hasMore: them.hasMore, items: [...them.items.filter((t) => !daCo.has(t.seq)), ...cu.items] };
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDangTaiCu(false);
    }
  };

  const cuocMoi = () => {
    setIdCuoc(null);
    setXemDanhSach(false);
    setDangGui(null);
  };

  const moCuoc = (id: string) => {
    setIdCuoc(id);
    setXemDanhSach(false);
    setDangGui(null);
  };

  const xoaCuoc = async (id: string) => {
    try {
      await del(`/assistant/conversations/${id}`);
      qc.removeQueries({ queryKey: keyTin(id) });
      await qc.invalidateQueries({ queryKey: KEY_CUOC });
      if (id === idCuoc) cuocMoi();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Sheet open={mo} onOpenChange={setMo}>
      <SheetTrigger asChild>
        <Button size="icon-lg" className="fixed right-4 bottom-4 z-40 size-12 rounded-full shadow-lg" aria-label="Mở trợ lý">
          <MessageCircle className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[92vw] gap-0 p-0 sm:max-w-md" aria-describedby={undefined}>
        <SheetHeader className="gap-2 border-b p-4 pr-12">
          <SheetTitle>Trợ lý</SheetTitle>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={guiXong} onClick={cuocMoi}>
              <Plus /> Cuộc trò chuyện mới
            </Button>
            <Button size="sm" variant={xemDanhSach ? "secondary" : "ghost"} onClick={() => setXemDanhSach((v) => !v)}>
              <History /> Cuộc cũ
            </Button>
          </div>
        </SheetHeader>
        {xemDanhSach ? (
          <div className="flex-1 overflow-y-auto">
            <DanhSachCuoc
              items={cuoc.data?.pages.flatMap((p) => p.items) ?? []}
              dangTai={cuoc.isPending}
              loi={cuoc.error}
              conTiep={!!cuoc.hasNextPage}
              dangTaiThem={cuoc.isFetchingNextPage}
              dangMo={idCuoc}
              onMo={moCuoc}
              onXoa={(id) => void xoaCuoc(id)}
              onTaiThem={() => void cuoc.fetchNextPage()}
              onThuLai={() => void cuoc.refetch()}
            />
          </div>
        ) : (
          <>
            <KhungTin
              idCuoc={idCuoc}
              items={items}
              conCu={!!tin.data?.hasMore}
              dangTaiCu={dangTaiCu}
              dangTai={idCuoc !== null && tin.isPending}
              loi={idCuoc !== null ? tin.error : null}
              cho={choCuocNay && dangGui ? { text: dangGui.text, loi: dangGui.loi } : null}
              dangCho={guiXong}
              goiY={goiY.data?.items ?? []}
              onGoiY={guiMoi}
              onTaiCu={() => void taiCu()}
              onGuiLai={() => dangGui && void guiTin(dangGui)}
              onBo={() => setDangGui(null)}
              onThuLai={() => void tin.refetch()}
            />
            <div className="border-t p-3">
              <ONhap khoa={guiXong || (dangGui !== null && choCuocNay)} onGui={guiMoi} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Nút "Trợ lý" góc dưới phải + khung trò chuyện bên phải. Chỉ đặt trong nhóm (app). */
export function TroLy() {
  return (
    <Suspense fallback={null}>
      <TroLyKhung />
    </Suspense>
  );
}
