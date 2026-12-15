"use client";

import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import type { TroLyCuocMuc } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Danh sách cuộc trò chuyện cũ: bấm để mở, nút thùng rác để xoá, "Tải thêm" theo nextCursor. */
export function DanhSachCuoc(props: {
  items: TroLyCuocMuc[];
  dangTai: boolean;
  loi: unknown;
  conTiep: boolean;
  dangTaiThem: boolean;
  dangMo: string | null;
  onMo: (id: string) => void;
  onXoa: (id: string) => void;
  onTaiThem: () => void;
  onThuLai: () => void;
}) {
  const { items, dangTai, loi, conTiep, dangTaiThem, dangMo, onMo, onXoa, onTaiThem, onThuLai } = props;
  if (dangTai) return <div className="flex justify-center p-6"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;
  if (loi)
    return (
      <div className="space-y-2 p-4 text-sm">
        <p className="text-destructive">{errorMessage(loi)}</p>
        <Button size="sm" variant="outline" onClick={onThuLai}>Thử lại</Button>
      </div>
    );
  if (items.length === 0) return <p className="p-4 text-sm text-muted-foreground">Chưa có cuộc trò chuyện nào.</p>;
  return (
    <ul className="divide-y">
      {items.map((c) => (
        <li key={c.id} className={cn("flex items-center gap-1 pr-2", c.id === dangMo && "bg-muted")}>
          <button type="button" onClick={() => onMo(c.id)} className="min-w-0 flex-1 px-4 py-2.5 text-left hover:bg-muted/60">
            <div className="truncate text-sm font-medium">{c.title || "Cuộc trò chuyện"}</div>
            <div className="text-xs text-muted-foreground">{timeAgo(c.lastMessageAt)}</div>
          </button>
          <Button variant="ghost" size="icon-sm" aria-label="Xoá cuộc trò chuyện" onClick={() => onXoa(c.id)}>
            <Trash2 />
          </Button>
        </li>
      ))}
      {conTiep && (
        <li className="p-3 text-center">
          <Button size="sm" variant="outline" disabled={dangTaiThem} onClick={onTaiThem}>
            {dangTaiThem ? "Đang tải…" : "Tải thêm"}
          </Button>
        </li>
      )}
    </ul>
  );
}
