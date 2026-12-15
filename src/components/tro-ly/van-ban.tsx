import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { TroLyHanhDong } from "@/lib/types";

type Khoi = { loai: "doan"; dong: string[] } | { loai: "gach"; dong: string[] };

/** Tách chữ của trợ lý thành đoạn / danh sách gạch đầu dòng. Chỉ nhận dạng dòng bắt đầu bằng "- ", mọi thứ khác là chữ thuần. */
function tachKhoi(text: string): Khoi[] {
  const out: Khoi[] = [];
  for (const dong of text.replace(/\r\n?/g, "\n").split("\n")) {
    const laGach = dong.startsWith("- ");
    const cuoi = out[out.length - 1];
    const noiDung = laGach ? dong.slice(2) : dong;
    if (cuoi && cuoi.loai === (laGach ? "gach" : "doan")) cuoi.dong.push(noiDung);
    else out.push({ loai: laGach ? "gach" : "doan", dong: [noiDung] });
  }
  return out;
}

/** Chữ của trợ lý: văn bản thuần, giữ xuống dòng, "- " thành gạch đầu dòng. Không render HTML / markdown. */
export function VanBan({ text }: { text: string }) {
  return (
    <div className="space-y-1.5 break-words">
      {tachKhoi(text).map((k, i) =>
        k.loai === "gach" ? (
          <ul key={i} className="list-disc space-y-0.5 pl-5">
            {k.dong.map((d, j) => (
              <li key={j}>{d}</li>
            ))}
          </ul>
        ) : (
          <p key={i} className="whitespace-pre-wrap">
            {k.dong.join("\n")}
          </p>
        ),
      )}
    </div>
  );
}

/** Chỉ nhận đường dẫn nội bộ (bắt đầu bằng "/"; loại "//" và "/\" vì trình duyệt hiểu là địa chỉ ngoài). */
export function hrefNoiBo(href: unknown): href is string {
  return typeof href === "string" && href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/\\");
}

export function TheHanhDong({ actions }: { actions: TroLyHanhDong[] }) {
  const hopLe = (actions ?? []).filter((a) => a && typeof a.label === "string" && a.label && hrefNoiBo(a.href));
  if (hopLe.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {hopLe.map((a) => (
        <Button key={a.href + a.label} asChild variant="outline" size="sm" className="h-auto max-w-full whitespace-normal py-1 text-left">
          <Link href={a.href}>{a.label}</Link>
        </Button>
      ))}
    </div>
  );
}
