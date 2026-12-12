"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, KeyRound, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { ActionDialog } from "@/components/common/action-dialog";
import { CopyButton } from "@/components/common/misc";
import { Pager } from "@/components/common/pager";
import { QueryState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { api, ApiError, post } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { genericStatus, identityState, roleLabels, ROLE_LABEL } from "@/lib/labels";
import type { Paged } from "@/lib/types";
import { useUrlPage, useUrlState } from "@/lib/use-url-state";

type U = { userId: string; email: string; username?: string; displayName: string; roles: string[]; status: string; blockedAt: string | null; blockedReason: string | null; identityStatus: string | null; createdAt: string };

function UserRow({ u, done }: { u: U; done: () => void }) {
  return (
      <TableRow>
        <TableCell className="pl-4">
          <div className="font-medium">{u.displayName} {u.username && <span className="text-xs font-normal text-muted-foreground">@{u.username}</span>}</div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            {u.email} <CopyButton value={u.userId} />
          </div>
        </TableCell>
        <TableCell className="text-sm">{roleLabels(u.roles).join(", ")}</TableCell>
        <TableCell>
          <StatusBadge entry={identityState(u.identityStatus, u.roles)} />
        </TableCell>
        <TableCell>{formatDateTime(u.createdAt)}</TableCell>
        <TableCell>
          <StatusBadge entry={genericStatus(u.status)} />
          {u.blockedReason && <div className="max-w-40 truncate text-xs text-muted-foreground">{u.blockedReason}</div>}
        </TableCell>
        <TableCell>
          <div className="flex justify-end gap-1">
            {u.status === "active" ? (
              <ActionDialog trigger={<Button size="xs" variant="outline"><Ban /> Khoá</Button>} title={`Khoá ${u.displayName}?`} destructive fields={[{ name: "reason", label: "Lý do", type: "textarea", required: true }]} onConfirm={async (v) => { await post(`/users/admin/${u.userId}/block`, { reason: v.reason }); done(); }} successMessage="Đã khoá tài khoản" />
            ) : (
              <Button
                size="xs"
                variant="outline"
                onClick={async () => {
                  try {
                    await post(`/users/admin/${u.userId}/unblock`);
                    toast.success("Đã mở khoá");
                    done();
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              >
                <Undo2 /> Mở khoá
              </Button>
            )}
            <ActionDialog trigger={<Button size="icon-xs" variant="ghost" aria-label="Đặt lại 2FA"><KeyRound /></Button>} title="Đặt lại xác thực hai lớp?" description="Dùng khi người dùng mất cả điện thoại lẫn mã dự phòng. Người dùng nhận email thông báo." onConfirm={() => post(`/users/admin/${u.userId}/2fa/reset`)} successMessage="Đã đặt lại 2FA" />
          </div>
        </TableCell>
      </TableRow>
  );
}

/**
 * Tra mã người xem (C24): mã in mờ lên ảnh / video khi người làm xem dữ liệu. Ảnh chụp màn hình bị lộ → nhập mã đọc được
 * trên ảnh để biết tài khoản nào đã xem. Mã khách vãng lai (trang vượt link) không tra được ở đây.
 */
function ViewerCodeLookup({ done }: { done: () => void }) {
  const [text, setText] = useState("");
  const [res, setRes] = useState<{ u: U | null; msg: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  async function tra() {
    // Chấp nhận chữ thường, khoảng trắng, dấu gạch: chuẩn hoá trước khi gọi.
    const ma = text.replace(/[\s-]/g, "").toUpperCase();
    if (!ma) return;
    setBusy(true);
    try {
      setRes({ u: await api<U>(`/users/admin/viewer-code/${encodeURIComponent(ma)}`), msg: null });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setRes({ u: null, msg: "Không có tài khoản mang mã này." });
      else if (e instanceof ApiError && e.code === "ma_khong_hop_le") setRes({ u: null, msg: "Mã không đúng dạng: gồm 8 ký tự chữ và số, ví dụ K7QM2XPD." });
      else setRes({ u: null, msg: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="text-base">Tra mã người xem</CardTitle>
        <CardDescription>Mã in mờ trên ảnh chụp màn hình bị lộ — nhập để biết ai đã chụp. Chỉ tra được mã của người có tài khoản; mã của khách vãng lai trên trang vượt link thì không.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void tra();
          }}
        >
          <Input className="w-56 font-mono uppercase" placeholder="Mã đọc trên ảnh, ví dụ K7QM2XPD" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="outline" disabled={busy || !text.trim()}>
            <Search /> Tra mã
          </Button>
        </form>
        {res?.msg && <p className="text-sm text-muted-foreground">{res.msg}</p>}
        {res?.u && (
          <Table>
            <TableBody>
              <UserRow u={res.u} done={() => { done(); setRes(null); }} />
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const [term, setTerm] = useUrlState("q", "");
  const [search, setSearch] = useState(term);
  const [role, setRole] = useUrlState("role", "all");
  const [status, setStatus] = useUrlState("status", "all");
  const [page, setPage] = useUrlPage();
  const q = useQuery({
    queryKey: ["admin-users", term, role, status, page],
    queryFn: () => api<Paged<U>>("/users/admin", { query: { search: term || undefined, role: role === "all" ? undefined : role, status: status === "all" ? undefined : status, page, pageSize: 20 } }),
  });
  const done = () => void qc.invalidateQueries({ queryKey: ["admin-users"] });
  return (
    <>
      <PageHeader title="Người dùng" description="Khoá có hiệu lực ngay: đăng nhập bị chặn, phiên đang dùng bị thu hồi, người bị khoá nhận email có lý do." />
      <ViewerCodeLookup done={done} />
      <form
        className="mb-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(search.trim());
          setPage(1);
        }}
      >
        <Input className="w-72" placeholder="Tìm email hoặc tên" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button type="submit" variant="outline">
          <Search /> Tìm
        </Button>
        <Select value={role} onValueChange={(v) => { setRole(v); setPage(1); }}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi vai trò</SelectItem>
            {Object.entries(ROLE_LABEL).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi trạng thái</SelectItem>
            <SelectItem value="active">Hoạt động</SelectItem>
            <SelectItem value="blocked">Bị khoá</SelectItem>
          </SelectContent>
        </Select>
      </form>
      <Card className="py-0">
        <CardContent className="px-0">
          <QueryState query={q} empty={(d) => d.items.length === 0}>
            {(d) => (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Tài khoản</TableHead>
                      <TableHead>Vai trò</TableHead>
                      <TableHead>Danh tính</TableHead>
                      <TableHead>Tạo lúc</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.items.map((u) => (
                      <UserRow key={u.userId} u={u} done={done} />
                    ))}
                  </TableBody>
                </Table>
                <div className="px-4 pb-3">
                  <Pager page={d.page} pageSize={d.pageSize} total={d.total} onChange={setPage} />
                </div>
              </>
            )}
          </QueryState>
        </CardContent>
      </Card>
    </>
  );
}
