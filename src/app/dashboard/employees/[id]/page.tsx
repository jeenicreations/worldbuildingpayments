import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEmployeeSummaryById } from "@/lib/queries";
import { EmployeeSummaryView } from "@/components/EmployeeSummaryView";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { id } = await params;
  if (user.role !== "admin" && user.employeeId !== id) {
    redirect("/dashboard");
  }

  const summary = getEmployeeSummaryById(id);
  if (!summary) notFound();

  return (
    <EmployeeSummaryView
      isAdmin={user.role === "admin"}
      employee={summary.employee}
      payments={summary.payments}
      adjustments={summary.adjustments}
      dailyHistory={summary.dailyHistory}
      monthlyHistory={summary.monthlyHistory}
    />
  );
}
