"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/common/page-header";
import { Loading } from "@/components/common/states";
import { api, put } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

type Pref = { type: string; label: string; mandatory: boolean; emailEnabled: boolean };

export default function NotificationSettingsPage() {
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: ["prefs"], queryFn: () => api<Pref[]>("/notifications/me/preferences") });

  async function toggle(p: Pref, on: boolean) {
    try {
      const r = await put<Pref[]>("/notifications/me/preferences", { items: [{ type: p.type, emailEnabled: on }] });
      qc.setQueryData(["prefs"], r);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <>
      <PageHeader title="Cài đặt thông báo" />
      <div className="max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle>Gửi email theo loại</CardTitle>
          </CardHeader>
          <CardContent>
            {prefs.isPending ? (
              <Loading />
            ) : (
              <div className="divide-y">
                {(prefs.data ?? []).map((p) => (
                  <label key={p.type} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="text-sm">{p.label}</span>
                      {p.mandatory && <span className="ml-2 text-xs text-muted-foreground">(bắt buộc)</span>}
                    </span>
                    <Switch checked={p.mandatory || p.emailEnabled} disabled={p.mandatory} onCheckedChange={(v) => void toggle(p, v)} />
                  </label>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
