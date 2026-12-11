"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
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

/**
 * Ô ngày giờ luôn theo dd/mm/yyyy, 24 giờ — không phụ thuộc ngôn ngữ trình duyệt (ô datetime-local gốc hiện
 * "12/30/2026 07:00 AM" khi trình duyệt để tiếng Anh). Giá trị vào / ra giữ dạng datetime-local "yyyy-MM-ddTHH:mm"
 * để chỗ dùng không phải đổi. `max` cùng dạng đó: vượt thì báo ngay dưới ô.
 */
export function DateTimeInput({
  value,
  onChange,
  max,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  max?: string;
  className?: string;
}) {
  const [text, setText] = useState(() => hienThi(value));
  const [error, setError] = useState<string | null>(null);
  const [prev, setPrev] = useState(value);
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
    if (max && v > max) {
      setError(`Muộn nhất ${hienThi(max)}.`);
      return;
    }
    setError(null);
    onChange(v);
  }

  return (
    <div className="space-y-1">
      <Input
        inputMode="numeric"
        placeholder="dd/mm/yyyy hh:mm"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        aria-invalid={Boolean(error)}
        className={cn(className)}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
