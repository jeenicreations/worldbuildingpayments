import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import {
  getAdminAllEmployeesMonthlyReport,
  getAdminEmployeesOverview,
} from "@/lib/tracker";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/employee");

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const overview = getAdminEmployeesOverview(user, year, month);
  const allReport = getAdminAllEmployeesMonthlyReport(user, year, month);

  return (
    <AdminDashboardClient
      initialYear={year}
      initialMonth={month}
      initialOverview={{
        employees: overview.employees,
        companyDailyTotal: overview.companyDailyTotal,
        companyMonthlyTotal: overview.companyMonthlyTotal,
        companyAllTimeTotal: overview.companyAllTimeTotal,
      }}
      initialAllDaysReport={allReport.days}
    />
  );
}
