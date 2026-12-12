import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEmployees } from "@/lib/queries";
import { buildReportData } from "@/lib/reports";
import { ReportsCenter } from "@/components/ReportsCenter";

export default async function ReportsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  const initialReport = buildReportData("daily");
  const employees = getEmployees("", true);

  return <ReportsCenter initialReport={initialReport} employees={employees} />;
}
