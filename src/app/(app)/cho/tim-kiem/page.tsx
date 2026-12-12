"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Empty, Loading } from "@/components/common/states";
import { LuotDuAn, TRANG, useThe } from "@/components/feed/luot-du-an";
import { OTimKiem } from "@/components/feed/o-tim-kiem";
import { useTags } from "@/hooks/use-tags";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { KHOA_TIM_KIEM } from "@/lib/feed-cache";
import { MODALITY_LABEL, TOOL_LABEL } from "@/lib/labels";
import { guiNgay } from "@/lib/reco-events";
import type { FacetCount, Modality, SearchPage, ToolKind } from "@/lib/types";
import { useUrlState } from "@/lib/use-url-state";

const TAT_CA = "tat-ca";

const SAP_XEP: { value: string; label: string }[] = [
  { value: "relevance", label: "Phù hợp nhất" },
  { value: "reward", label: "Thưởng cao trước" },
  { value: "deadline", label: "Sắp hết hạn trước" },
  { value: "newest", label: "Mới đăng trước" },
];

/**
 * Kết quả tìm dự án (kiến trúc 3.62) — /cho/tim-kiem?q=&modality=&domain=&language=&tool=&minReward=&maxMinutes=&noTest=1&sort=
 * Mọi bộ lọc nằm trên URL (chia sẻ / quay lại được). Thẻ dùng lại kiểu lướt của Chợ dự án. Mỗi bộ lọc hiện số dự án khớp.
 */
export default function TimKiemPage() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [modality, setModality] = useUrlState("modality", TAT_CA);
  const [domain, setDomain] = useUrlState("domain", TAT_CA);
  const [language, setLanguage] = useUrlState("language", TAT_CA);
  const [tool, setTool] = useUrlState("tool", TAT_CA);
  const [minReward, setMinReward] = useUrlState("minReward", "");
  const [maxMinutes, setMaxMinutes] = useUrlState("maxMinutes", "");
  const [noTest, setNoTest] = useUrlState("noTest", "");
  const [sort, setSort] = useUrlState("sort", "relevance");
  const [moLoc, setMoLoc] = useState(false);
  const [an, setAn] = useState<Set<string>>(() => new Set());
  const { name } = useTags();

  const boLoc = {
    q: q || undefined,
    modality: modality === TAT_CA ? undefined : modality,
    domain: domain === TAT_CA ? undefined : domain,
    language: language === TAT_CA ? undefined : language,
    tool: tool === TAT_CA ? undefined : tool,
    minReward: /^\d+$/.test(minReward) ? minReward : undefined,
    maxMinutes: /^\d+$/.test(maxMinutes) && Number(maxMinutes) > 0 ? maxMinutes : undefined,
    noEntranceTest: noTest === "1" ? "true" : undefined,
    sort,
  };

  const kq = useInfiniteQuery({
    queryKey: [KHOA_TIM_KIEM, boLoc],
    queryFn: async ({ pageParam }) => {
      if (!pageParam) await guiNgay();
      return api<SearchPage>("/projects/search", { query: { ...boLoc, pageSize: TRANG, cursor: pageParam ?? undefined } });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: (n, e) => !(e instanceof ApiError && e.status === 503) && n < 1,
  });
  const the = useThe(kq.data?.pages, an);
  const dau = kq.data?.pages[0];
  const nhom = dau?.facets;

  const dangLoc =
    [modality, domain, language, tool].some((x) => x !== TAT_CA) || !!boLoc.minReward || !!boLoc.maxMinutes || noTest === "1";

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href="/cho">
            <ArrowLeft /> Chợ dự án
          </Link>
        </Button>
        <OTimKiem key={q} giaTriDau={q} className="flex-1" />
        <Button variant={moLoc || dangLoc ? "secondary" : "outline"} size="sm" onClick={() => setMoLoc((x) => !x)}>
          <SlidersHorizontal /> Bộ lọc{dangLoc ? " (đang lọc)" : ""}
        </Button>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="w-44" aria-label="Sắp xếp">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SAP_XEP.map((x) => (
              <SelectItem key={x.value} value={x.value}>
                {x.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {moLoc && (
        <div className="mb-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-4">
          <ChonNhom
            nhan="Loại dữ liệu"
            value={modality}
            onChange={setModality}
            ds={nhom?.modality}
            ten={(k) => MODALITY_LABEL[k as Modality] ?? k}
          />
          <ChonNhom nhan="Lĩnh vực" value={domain} onChange={setDomain} ds={nhom?.domains} ten={(k) => name("domain", k)} />
          <ChonNhom nhan="Ngôn ngữ" value={language} onChange={setLanguage} ds={nhom?.languages} ten={(k) => name("language", k)} />
          <ChonNhom nhan="Công cụ" value={tool} onChange={setTool} ds={nhom?.tools} ten={(k) => TOOL_LABEL[k as ToolKind] ?? k} />
          <div className="grid gap-1.5">
            <Label htmlFor="min-reward">Thưởng tối thiểu (đ)</Label>
            <Input
              id="min-reward"
              inputMode="numeric"
              defaultValue={minReward}
              placeholder="VD 20000"
              onBlur={(e) => setMinReward(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="max-minutes">Làm xong trong (phút)</Label>
            <Input
              id="max-minutes"
              inputMode="numeric"
              defaultValue={maxMinutes}
              placeholder="VD 15"
              onBlur={(e) => setMaxMinutes(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="flex items-center gap-2 self-end pb-2">
            <Switch id="no-test" checked={noTest === "1"} onCheckedChange={(v) => setNoTest(v ? "1" : "")} />
            <Label htmlFor="no-test">Không cần bài test đầu vào</Label>
          </div>
          {dangLoc && (
            <div className="self-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setModality(TAT_CA);
                  setDomain(TAT_CA);
                  setLanguage(TAT_CA);
                  setTool(TAT_CA);
                  setMinReward("");
                  setMaxMinutes("");
                  setNoTest("");
                }}
              >
                Bỏ mọi bộ lọc
              </Button>
            </div>
          )}
        </div>
      )}

      {dau && (
        <p className="mb-2 text-sm text-muted-foreground">
          {dau.total === 0 ? "Không có dự án nào khớp" : `${dau.total.toLocaleString("vi-VN")} dự án khớp`}
          {q ? ` với “${q}”` : ""}
        </p>
      )}

      {kq.isLoading ? (
        <Loading label="Đang tìm dự án…" />
      ) : kq.isError && the.length === 0 ? (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{errorMessage(kq.error)}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void kq.refetch()}>
                <RefreshCw /> Thử lại
              </Button>
              <Button size="sm" asChild>
                <Link href="/cho">Về Chợ dự án</Link>
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      ) : (
        <LuotDuAn
          the={the}
          hasNextPage={kq.hasNextPage}
          isFetchingNextPage={kq.isFetchingNextPage}
          fetchNextPage={() => void kq.fetchNextPage()}
          onHide={(id) => setAn((s) => new Set(s).add(id))}
          onRefresh={() => {
            setAn(new Set());
            void kq.refetch();
          }}
          trong={
            <Empty title="Không tìm thấy dự án phù hợp">
              {dangLoc ? "Thử bỏ bớt bộ lọc hoặc đổi từ khoá." : "Thử từ khoá khác — gõ không dấu hay sai vài chữ vẫn tìm được."}
            </Empty>
          }
        />
      )}
    </>
  );
}

/** Một bộ lọc theo nhóm, mỗi lựa chọn kèm số dự án khớp (đếm ở trang đầu). Giá trị đang chọn luôn có trong danh sách. */
function ChonNhom({
  nhan,
  value,
  onChange,
  ds,
  ten,
}: {
  nhan: string;
  value: string;
  onChange: (v: string) => void;
  ds: FacetCount[] | undefined;
  ten: (k: string) => string;
}) {
  const muc = [...(ds ?? [])];
  if (value !== TAT_CA && !muc.some((x) => x.key === value)) muc.unshift({ key: value, count: 0 });
  return (
    <div className="grid gap-1.5">
      <Label>{nhan}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={nhan}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TAT_CA}>Tất cả</SelectItem>
          {muc.map((x) => (
            <SelectItem key={x.key} value={x.key}>
              {ten(x.key)} ({x.count.toLocaleString("vi-VN")})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
