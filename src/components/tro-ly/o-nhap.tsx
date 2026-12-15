"use client";

import { useState } from "react";
import { SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const TOI_DA_KY_TU = 1000;

/** Ô nhập: Enter gửi, Shift+Enter xuống dòng (không gửi khi đang gõ dấu tiếng Việt bằng bộ gõ). */
export function ONhap({ khoa, onGui }: { khoa: boolean; onGui: (text: string) => void }) {
  const [text, setText] = useState("");
  const gui = () => {
    const t = text.trim();
    if (!t || khoa) return;
    onGui(t);
    setText("");
  };
  return (
    <div className="flex items-end gap-2">
      <Textarea
        value={text}
        maxLength={TOI_DA_KY_TU}
        disabled={khoa}
        rows={2}
        placeholder="Nhập câu hỏi…"
        aria-label="Câu hỏi cho trợ lý"
        className="max-h-32 min-h-10 resize-none"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            gui();
          }
        }}
      />
      <Button size="icon" aria-label="Gửi" disabled={khoa || !text.trim()} onClick={gui}>
        <SendHorizontal />
      </Button>
    </div>
  );
}
