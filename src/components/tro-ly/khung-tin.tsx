"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import type { TroLyTin } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TheHanhDong, VanBan } from "./van-ban";

/** Câu đang gửi / gửi lỗi, hiện ở cuối thân khung (chưa nằm trong danh sách tin đã lưu). */
export type TinCho = { text: string; loi: string | null };

function Bong({ tin }: { tin: TroLyTin }) {
  const laToi = tin.sender === "user";
  return (
    <div className={cn("flex", laToi ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[88%] rounded-2xl px-3 py-2 text-sm", laToi ? "bg-primary text-primary-foreground" : "bg-muted")}>
        <VanBan text={tin.text} />
        {!laToi && <TheHanhDong actions={tin.actions} />}
      </div>
    </div>
  );
}

/** Thân khung: tin cũ → mới, cuộn lên đầu thì tải tin cũ hơn, tự cuộn xuống cuối khi có tin mới. */
export function KhungTin(props: {
  idCuoc: string | null;
  items: TroLyTin[];
  conCu: boolean;
  dangTaiCu: boolean;
  dangTai: boolean;
  loi: unknown;
  cho: TinCho | null;
  dangCho: boolean;
  goiY: string[];
  onGoiY: (q: string) => void;
  onTaiCu: () => void;
  onGuiLai: () => void;
  onBo: () => void;
  onThuLai: () => void;
}) {
  const { idCuoc, items, conCu, dangTaiCu, dangTai, loi, cho, dangCho, goiY, onGoiY, onTaiCu, onGuiLai, onBo, onThuLai } = props;
  const ref = useRef<HTMLDivElement>(null);
  const chieuCaoTruoc = useRef<number | null>(null);
  const cuoi = items.length ? items[items.length - 1].seq : 0;
  const dau = items.length ? items[0].seq : 0;

  // Có tin mới (hoặc đổi cuộc / đang chờ) → xuống cuối.
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [idCuoc, cuoi, cho, dangCho, dangTai]);

  // Vừa chèn tin cũ lên đầu → giữ nguyên chỗ đang đọc.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && chieuCaoTruoc.current !== null) {
      el.scrollTop += el.scrollHeight - chieuCaoTruoc.current;
      chieuCaoTruoc.current = null;
    }
  }, [dau]);

  const lenDau = () => {
    const el = ref.current;
    if (el && el.scrollTop < 40 && conCu && !dangTaiCu) {
      chieuCaoTruoc.current = el.scrollHeight;
      onTaiCu();
    }
  };

  const trong = !dangTai && !loi && items.length === 0 && !cho;

  return (
    <div ref={ref} onScroll={lenDau} className="flex-1 space-y-3 overflow-y-auto p-4">
      {dangTai && <div className="flex justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>}
      {loi != null && (
        <div className="space-y-2 text-sm">
          <p className="text-destructive">{errorMessage(loi)}</p>
          <Button size="sm" variant="outline" onClick={onThuLai}>Thử lại</Button>
        </div>
      )}
      {dangTaiCu && <div className="flex justify-center"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>}
      {items.map((t) => (
        <Bong key={t.id} tin={t} />
      ))}
      {cho && (
        <>
          <div className="flex justify-end">
            <div className="max-w-[88%] rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">
              <VanBan text={cho.text} />
            </div>
          </div>
          {cho.loi ? (
            <div className="space-y-2 text-sm" role="alert">
              <p className="text-destructive">{cho.loi}</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={onGuiLai}>Gửi lại</Button>
                <Button size="sm" variant="ghost" onClick={onBo}>Bỏ</Button>
              </div>
            </div>
          ) : (
            <div className="flex justify-start" role="status">
              <div className="flex items-center gap-2 rounded-2xl bg-muted px-3 py-2 text-sm text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" /> Đang trả lời…
              </div>
            </div>
          )}
        </>
      )}
      {trong && goiY.length > 0 && (
        <div className="flex flex-col items-start gap-2">
          {goiY.map((q) => (
            <Button key={q} variant="outline" size="sm" className="h-auto max-w-full whitespace-normal py-1.5 text-left" onClick={() => onGoiY(q)}>
              {q}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
