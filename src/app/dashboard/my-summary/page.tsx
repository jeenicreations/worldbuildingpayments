import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEmployeeSummaryById } from "@/lib/queries";
import { EmployeeSummaryView } from "@/components/EmployeeSummaryView";

export default async function MySummaryPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.employeeId) notFound();

  const summary = getEmployeeSummaryById(user.employeeId);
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
