import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEmployeeDashboardState } from "@/lib/tracker";
import { EmployeeWorkBox } from "@/components/EmployeeWorkBox";

export default async function EmployeePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "admin") redirect("/admin");

  const state = getEmployeeDashboardState(user);

  return (
    <EmployeeWorkBox
      nickname={state.nickname}
      currentMonthLabel={state.currentMonthLabel}
      initialTodayCount={state.todayCount}
    />
  );
}
