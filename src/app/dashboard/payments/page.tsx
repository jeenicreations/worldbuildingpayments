import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getLedgerRows } from "@/lib/queries";
import { PaymentLedgerTable } from "@/components/PaymentLedgerTable";

export default async function PaymentsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const initialRows = getLedgerRows({
    employeeId: user.role === "admin" ? undefined : user.employeeId || "__none__",
    sortBy: "date_desc",
  });

  return <PaymentLedgerTable initialRows={initialRows} role={user.role} />;
}
