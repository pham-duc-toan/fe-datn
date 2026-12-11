"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import type { SearchSuggestion } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Chờ người dùng ngừng gõ chừng này rồi mới hỏi gợi ý. */
const CHO_GO_MS = 250;

/** Giá trị đã ổn định sau {CHO_GO_MS} ms không đổi. */
function useOnDinh(v: string, ms: number) {
  const [onDinh, setOnDinh] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setOnDinh(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return onDinh;
}

/**
 * Ô tìm dự án (kiến trúc 3.62): gõ thì gợi ý tối đa 8 tên dự án bạn làm được; Enter hoặc bấm kính lúp → trang kết quả
 * /cho/tim-kiem?q=. Chọn một gợi ý → mở thẳng dự án. Tìm kiếm tạm ngừng thì gợi ý im lặng, Enter vẫn sang trang kết quả
 * (trang đó báo bằng lời). Giá trị đầu đổi (URL đổi) thì nơi dùng đặt key mới để ô được dựng lại.
 */
export function OTimKiem({ giaTriDau = "", className }: { giaTriDau?: string; className?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(giaTriDau);
  const [mo, setMo] = useState(false);
  const [chon, setChon] = useState(-1);
  const khung = useRef<HTMLDivElement>(null);
  const qOnDinh = useOnDinh(q.trim(), CHO_GO_MS);

  const goiY = useQuery({
    queryKey: ["search-suggest", qOnDinh],
    queryFn: ({ signal }) => api<SearchSuggestion[]>("/projects/search/suggest", { query: { q: qOnDinh }, signal }),
    enabled: qOnDinh.length >= 2,
    staleTime: 30_000,
    retry: false,
  });
  const ds = qOnDinh.length >= 2 ? (goiY.data ?? []) : [];

  // Bấm ra ngoài → đóng danh sách gợi ý.
  useEffect(() => {
    const dong = (e: MouseEvent) => {
      if (khung.current && !khung.current.contains(e.target as Node)) setMo(false);
    };
    document.addEventListener("mousedown", dong);
    return () => document.removeEventListener("mousedown", dong);
  }, []);

  const tim = (tu: string) => {
    const s = tu.trim();
    setMo(false);
    router.push(s ? `/cho/tim-kiem?q=${encodeURIComponent(s)}` : "/cho/tim-kiem");
  };

  return (
    <div ref={khung} className={cn("relative w-full max-w-md", className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (mo && chon >= 0 && ds[chon]) router.push(`/cho/${ds[chon].id}`);
          else tim(q);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setMo(true);
            setChon(-1);
          }}
          onFocus={() => setMo(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setMo(true);
              setChon((i) => Math.min(ds.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setChon((i) => Math.max(-1, i - 1));
            } else if (e.key === "Escape") {
              setMo(false);
            }
          }}
          placeholder="Tìm dự án theo tên, câu hỏi, nhãn…"
          aria-label="Tìm dự án"
          maxLength={200}
          className="pr-9 pl-9"
        />
        {q && (
          <button
            type="button"
            aria-label="Xoá ô tìm"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setQ("");
              setChon(-1);
            }}
          >
            <X className="size-4" />
          </button>
        )}
      </form>
      {mo && ds.length > 0 && (
        <ul role="listbox" className="absolute z-30 mt-1 w-full overflow-hidden rounded-md border bg-popover py-1 text-sm shadow-md">
          {ds.map((x, i) => (
            <li key={x.id} role="option" aria-selected={i === chon}>
              <button
                type="button"
                className={cn("block w-full truncate px-3 py-1.5 text-left hover:bg-accent", i === chon && "bg-accent")}
                onMouseEnter={() => setChon(i)}
                onClick={() => {
                  setMo(false);
                  router.push(`/cho/${x.id}`);
                }}
              >
                {x.name}
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="block w-full px-3 py-1.5 text-left text-muted-foreground hover:bg-accent" onClick={() => tim(q)}>
              Xem mọi kết quả cho “{q.trim()}”
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
