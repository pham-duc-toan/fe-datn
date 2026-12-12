"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { ActionDialog } from "@/components/common/action-dialog";
import { QueryState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { UserName } from "@/components/common/user-name";
import { api, ApiError, del, post } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { linkStatus } from "@/lib/labels";
import type { ShortLink } from "@/lib/types";

/** Tách tên miền từ chữ người dùng dán (cả link đầy đủ) — cùng luật với máy chủ: bỏ scheme, userinfo, cổng, đường dẫn, query, fragment, dấu chấm cuối, "www.", chữ thường. */
function tenMienTuChuoi(raw: string): string {
  let s = raw.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^\/\//, "");
  s = s.split(/[/?#]/)[0];
  const at = s.lastIndexOf("@");
  if (at >= 0) s = s.slice(at + 1);
  s = s.replace(/:\d*$/, "").replace(/\.+$/, "").toLowerCase();
  return s.replace(/^www\./, "");
}

type Domain = { domain: string; reason: string; createdAt: string; disabledLinkCount: number };
type Flag = { referrerId: string; referredId: string; reasons: string; createdAt: string };
const FLAG_REASON: Record<string, string> = { trung_ip_nguoi_gioi_thieu: "Trùng IP người giới thiệu", nhieu_tai_khoan_cung_ip: "Nhiều tài khoản cùng IP", dot_bien: "Tăng đột biến" };

/** Nhận mã link hoặc cả link rút gọn dạng .../g/{mã} (có thể kèm ? hoặc #) → trả mã. */
function tachMaLink(raw: string): string {
  const t = raw.trim();
  const i = t.indexOf("/g/");
  const phanSau = i >= 0 ? t.slice(i + 3) : t;
  const m = phanSau.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
  return m.split("/").pop() ?? "";
}

/** Tìm một link theo mã rồi vô hiệu hoá (link vi phạm admin tự phát hiện). */
function DisableLinkCard() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<ShortLink | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function find() {
    const code = tachMaLink(text);
    if (!code) return;
    setBusy(true);
    setError(null);
    setLink(null);
    try {
      setLink(await api<ShortLink>(`/links/admin/by-code/${encodeURIComponent(code)}`));
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "Không tìm thấy link có mã này" : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const daVoHieu = link != null && link.status !== "active" && link.status !== "pendingScan";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Vô hiệu hoá một link</CardTitle>
        <CardDescription>Nhập mã link, hoặc dán cả link rút gọn (dạng .../g/mã). Link bị vô hiệu hoá ngừng hoạt động ngay.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex max-w-xl gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Mã link hoặc link rút gọn" />
          <Button type="submit" disabled={busy || !tachMaLink(text)}>
            {busy ? <Loader2 className="animate-spin" /> : <Search />} Tìm
          </Button>
        </form>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {link && (
          <div className="space-y-3 rounded-lg border p-4 text-sm">
            <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[9rem_1fr]">
              <dt className="text-muted-foreground">Mã link</dt>
              <dd className="font-mono">/g/{link.code}</dd>
              <dt className="text-muted-foreground">Link đích</dt>
              <dd className="break-all">{link.destinationUrl}</dd>
              <dt className="text-muted-foreground">Trạng thái</dt>
              <dd>
                <StatusBadge entry={linkStatus(link.status)} />
                {link.statusReason && <span className="ml-2 text-muted-foreground">{link.statusReason}</span>}
              </dd>
              <dt className="text-muted-foreground">Người chia sẻ</dt>
              <dd>{link.ownerId ? <UserName id={link.ownerId} /> : "—"}</dd>
              <dt className="text-muted-foreground">Ngày tạo</dt>
              <dd>{formatDateTime(link.createdAt)}</dd>
            </dl>
            {daVoHieu ? (
              <Button variant="destructive" size="sm" disabled>
                Link đã được vô hiệu hoá
              </Button>
            ) : (
              <ActionDialog
                trigger={<Button variant="destructive" size="sm">Vô hiệu hoá</Button>}
                title="Vô hiệu hoá link"
                destructive
                description="Link ngừng hoạt động ngay. Tiền đã trả cho người chia sẻ không thu hồi được."
                fields={[{ name: "reason", label: "Lý do", type: "textarea", required: true }]}
                successMessage="Đã vô hiệu hoá link"
                onConfirm={async (v) => {
                  await post(`/links/admin/${link.id}/disable`, { reason: v.reason });
                  setLink({ ...link, status: "disabled", statusReason: String(v.reason) });
                }}
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminLinksPage() {
  const qc = useQueryClient();
  const params = useSearchParams();
  const domains = useQuery({ queryKey: ["blocked-domains"], queryFn: () => api<Domain[]>("/links/admin/blocked-domains") });
  const flagged = useQuery({ queryKey: ["flagged-referrals"], queryFn: () => api<Flag[]>("/links/admin/referrals/flagged") });
  const inv = (k: string) => void qc.invalidateQueries({ queryKey: [k] });

  return (
    <>
      <PageHeader title="Kiểm duyệt link" description="Vô hiệu hoá một link, tên miền bị chặn, giới thiệu nghi lạm dụng." />
      <Tabs defaultValue={params.get("tab") ?? "vo-hieu"}>
        <TabsList>
          <TabsTrigger value="vo-hieu">Vô hiệu hoá một link</TabsTrigger>
          <TabsTrigger value="ten-mien">Tên miền bị chặn</TabsTrigger>
          <TabsTrigger value="gioi-thieu">Giới thiệu nghi lạm dụng</TabsTrigger>
        </TabsList>
        <TabsContent value="vo-hieu" className="mt-4">
          <DisableLinkCard />
        </TabsContent>
        <TabsContent value="ten-mien" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle>Tên miền bị chặn</CardTitle>
                <CardDescription>Chặn cả tên miền con và vô hiệu hoá ngay mọi link đang chạy tới đó.</CardDescription>
              </div>
              <ActionDialog
                trigger={<Button size="sm"><Plus /> Chặn tên miền</Button>}
                title="Chặn tên miền"
                fields={[
                  {
                    name: "domain",
                    label: "Tên miền hoặc link",
                    required: true,
                    placeholder: "casino.com hoặc https://casino.com/khuyen-mai",
                    preview: (v) => {
                      const d = tenMienTuChuoi(v);
                      return d ? `Sẽ chặn: ${d}` : null;
                    },
                  },
                  { name: "reason", label: "Lý do", required: true },
                ]}
                onConfirm={async (v) => {
                  const r = await post<Domain>("/links/admin/blocked-domains", { domain: v.domain, reason: v.reason });
                  toast.success(`Đã chặn — vô hiệu hoá ${r.disabledLinkCount} link`);
                  inv("blocked-domains");
                }}
              />
            </CardHeader>
            <CardContent>
              <QueryState query={domains} empty={(d) => d.length === 0}>
                {(d) => (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tên miền</TableHead>
                        <TableHead>Lý do</TableHead>
                        <TableHead>Lúc</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {d.map((x) => (
                        <TableRow key={x.domain}>
                          <TableCell className="font-mono">{x.domain}</TableCell>
                          <TableCell>{x.reason}</TableCell>
                          <TableCell>{formatDateTime(x.createdAt)}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              onClick={async () => {
                                try {
                                  await del(`/links/admin/blocked-domains/${encodeURIComponent(x.domain)}`);
                                  inv("blocked-domains");
                                } catch (e) {
                                  toast.error(errorMessage(e));
                                }
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </QueryState>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="gioi-thieu" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Giới thiệu bị gắn cờ</CardTitle>
              <CardDescription>Người dùng vẫn nhập mã thành công, nhưng hoa hồng chỉ tính sau khi admin chấp nhận.</CardDescription>
            </CardHeader>
            <CardContent>
              <QueryState query={flagged} empty={(d) => d.length === 0}>
                {(d) => (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Người giới thiệu</TableHead>
                        <TableHead>Người được mời</TableHead>
                        <TableHead>Dấu hiệu</TableHead>
                        <TableHead>Lúc</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {d.map((f) => (
                        <TableRow key={f.referredId}>
                          <TableCell>
                            <UserName id={f.referrerId} />
                          </TableCell>
                          <TableCell>
                            <UserName id={f.referredId} />
                          </TableCell>
                          <TableCell className="text-sm">
                            {f.reasons
                              .split(/[,;\s]+/)
                              .filter(Boolean)
                              .map((r) => FLAG_REASON[r] ?? r)
                              .join(", ")}
                          </TableCell>
                          <TableCell>{formatDateTime(f.createdAt)}</TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <Button
                                size="xs"
                                onClick={async () => {
                                  try {
                                    await post(`/links/admin/referrals/${f.referredId}/approve`);
                                    inv("flagged-referrals");
                                  } catch (e) {
                                    toast.error(errorMessage(e));
                                  }
                                }}
                              >
                                <Check /> Chấp nhận
                              </Button>
                              <ActionDialog trigger={<Button size="xs" variant="outline"><X /> Từ chối</Button>} title="Từ chối giới thiệu" fields={[{ name: "reason", label: "Lý do", required: true }]} onConfirm={async (v) => { await post(`/links/admin/referrals/${f.referredId}/reject`, { reason: v.reason }); inv("flagged-referrals"); }} />
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </QueryState>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
