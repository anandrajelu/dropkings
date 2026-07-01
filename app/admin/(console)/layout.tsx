import { requireOrganizer } from "@/lib/auth/session";
import { TopBar } from "@/components/admin/TopBar";
import { ToastProvider } from "@/components/ui/toast";

// Organizer console always renders uncached, live DB state (TDD §9.2).
export const dynamic = "force-dynamic";

export default async function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Backstop guard for the whole console; every admin action re-checks too.
  await requireOrganizer();

  return (
    <ToastProvider>
      <TopBar />
      <div className="dk-wrap">{children}</div>
    </ToastProvider>
  );
}
