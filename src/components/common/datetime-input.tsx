"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** "yyyy-MM-ddTHH:mm" (giá trị kiểu datetime-local) → "dd/mm/yyyy HH:mm". */
function hienThi(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "";
}

/** "dd/mm/yyyy HH:mm" (giờ bỏ trống = 23:59) → "yyyy-MM-ddTHH:mm"; sai ngày (31/02…) → null. */
function docVao(s: string): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?\s*$/.exec(s);
  if (!m) return null;
  const [d, mo, y, h, mi] = [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 23 : Number(m[4]), m[5] === undefined ? 59 : Number(m[5])];
  const t = new Date(y, mo - 1, d, h, mi);
  if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d || h > 23 || mi > 59) return null;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${y}-${p(mo)}-${p(d)}T${p(h)}:${p(mi)}`;
}

const p2 = (n: number) => String(n).padStart(2, "0");

/** "yyyy-MM-ddTHH:mm" → [ngày (00:00 giờ máy), giờ, phút]; rỗng / sai → null. */
function tach(v: string): [Date, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  return m ? [new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), Number(m[4]), Number(m[5])] : null;
}

/** Ngày + giờ + phút → "yyyy-MM-ddTHH:mm". */
function ghep(d: Date, h: number, mi: number): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(h)}:${p2(mi)}`;
}

/**
 * Ô ngày giờ luôn theo dd/mm/yyyy, 24 giờ — không phụ thuộc ngôn ngữ trình duyệt (ô datetime-local gốc hiện
 * "12/30/2026 07:00 AM" khi trình duyệt để tiếng Anh). Giá trị vào / ra giữ dạng datetime-local "yyyy-MM-ddTHH:mm"
 * để chỗ dùng không phải đổi. `min` / `max` cùng dạng đó: gõ vượt thì báo ngay dưới ô; trong lịch, ngày ngoài khoảng bị mờ.
 * Nút lịch bên cạnh mở bảng chọn ngày (tuần bắt đầu thứ Hai) + giờ / phút; chọn xong điền vào ô chữ.
 */
export function DateTimeInput({
  value,
  onChange,
  min,
  max,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  min?: string;
  max?: string;
  className?: string;
}) {
  const [text, setText] = useState(() => hienThi(value));
  const [error, setError] = useState<string | null>(null);
  const [prev, setPrev] = useState(value);
  const [open, setOpen] = useState(false);
  // Giá trị đổi từ ngoài (tải lại dự án) → hiện theo giá trị mới (chỉnh state ngay lúc render, không qua effect).
  if (value !== prev) {
    setPrev(value);
    if (docVao(text) !== value) setText(hienThi(value));
  }

  function commit(s: string) {
    setText(s);
    if (!s.trim()) {
      setError(null);
      onChange("");
      return;
    }
    const v = docVao(s);
    if (!v) {
      setError("Nhập theo dạng ngày/tháng/năm giờ:phút, ví dụ 30/12/2026 17:00.");
      return;
    }
    if (min && v < min) {
      setError(`Sớm nhất ${hienThi(min)}.`);
      return;
    }
    if (max && v > max) {
      setError(`Muộn nhất ${hienThi(max)}.`);
      return;
    }
    setError(null);
    onChange(v);
  }

  // Chọn từ lịch: ghép ngày + giờ + phút, kẹp vào [min, max] rồi điền vào ô chữ.
  const hienTai = tach(docVao(text) ?? value);
  function chon(d: Date, h: number, mi: number) {
    let v = ghep(d, h, mi);
    if (min && v < min) v = min;
    if (max && v > max) v = max;
    setText(hienThi(v));
    setError(null);
    onChange(v);
  }
  const ngayMin = min ? tach(min)?.[0] : undefined;
  const ngayMax = max ? tach(max)?.[0] : undefined;
  const disabled = [...(ngayMin ? [{ before: ngayMin }] : []), ...(ngayMax ? [{ after: ngayMax }] : [])];
  // Chưa có giá trị: ngày chọn lấy giờ mặc định 23:59 (giống khi gõ ngày không kèm giờ).
  const gio = hienTai?.[1] ?? 23;
  const phut = hienTai?.[2] ?? 59;
  const selectCls = "h-8 rounded-md border bg-background px-2 text-sm";

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <Input
          inputMode="numeric"
          placeholder="dd/mm/yyyy hh:mm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          aria-invalid={Boolean(error)}
          className={cn(className)}
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label="Chọn ngày giờ từ lịch" className="shrink-0">
              <CalendarDays />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto gap-1 p-0">
            <Calendar
              mode="single"
              selected={hienTai?.[0]}
              defaultMonth={hienTai?.[0] ?? ngayMin ?? undefined}
              onSelect={(d) => d && chon(d, gio, phut)}
              disabled={disabled}
            />
            <div className="flex items-center justify-center gap-2 border-t px-3 py-2 text-sm">
              <span className="text-muted-foreground">Giờ</span>
              <select
                aria-label="Giờ"
                className={selectCls}
                value={gio}
                disabled={!hienTai}
                onChange={(e) => hienTai && chon(hienTai[0], Number(e.target.value), phut)}
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {p2(h)}
                  </option>
                ))}
              </select>
              <span>:</span>
              <select
                aria-label="Phút"
                className={selectCls}
                value={phut}
                disabled={!hienTai}
                onChange={(e) => hienTai && chon(hienTai[0], gio, Number(e.target.value))}
              >
                {Array.from({ length: 60 }, (_, m) => (
                  <option key={m} value={m}>
                    {p2(m)}
                  </option>
                ))}
              </select>
              <Button type="button" size="sm" className="ml-2" onClick={() => setOpen(false)}>
                Xong
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
