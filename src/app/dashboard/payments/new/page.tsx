import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEmployees } from "@/lib/queries";
import { PaymentForm } from "@/components/PaymentForm";

export default async function NewPaymentPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const employees =
    user.role === "admin"
      ? getEmployees("", true).filter((e) => e.status === "active")
      : [];

  return <PaymentForm user={user} employees={employees} />;
}
