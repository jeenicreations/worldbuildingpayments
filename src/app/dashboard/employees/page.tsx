import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEmployees } from "@/lib/queries";
import { EmployeesManager } from "@/components/EmployeesManager";

export default async function EmployeesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  const employees = getEmployees();
  return <EmployeesManager initialEmployees={employees} />;
}
