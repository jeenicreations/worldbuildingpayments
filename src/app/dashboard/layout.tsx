import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getDashboardSummary } from "@/lib/queries";
import { DashboardShell } from "@/components/DashboardShell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const summary = getDashboardSummary(user);

  return (
    <DashboardShell
      user={user}
      pendingAdjustmentsCount={summary.pendingAdjustmentsCount}
    >
      {children}
    </DashboardShell>
  );
}
