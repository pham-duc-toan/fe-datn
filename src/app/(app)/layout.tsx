import { AppShell } from "@/components/layout/app-shell";
import { TroLy } from "@/components/tro-ly/tro-ly";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      {children}
      <TroLy />
    </AppShell>
  );
}
