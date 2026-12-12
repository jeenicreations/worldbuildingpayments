import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAdjustments, getEmployees } from "@/lib/queries";
import { AdjustmentsManager } from "@/components/AdjustmentsManager";

export default async function AdjustmentsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const isAdmin = user.role === "admin";
  const employees = isAdmin
    ? getEmployees("", true).filter((e) => e.status === "active")
    : [];
  const adjustments = getAdjustments({
    employeeId: isAdmin ? undefined : user.employeeId || "__none__",
  });

  return (
    <AdjustmentsManager
      user={user}
      employees={employees}
      initialAdjustments={adjustments}
    />
  );
}
