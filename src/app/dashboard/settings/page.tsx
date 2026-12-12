import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getGoogleSheetsStatus, getSyncLogs } from "@/lib/google-sheets";
import { SheetsSettingsPanel } from "@/components/SheetsSettingsPanel";

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  const status = getGoogleSheetsStatus();
  const logs = getSyncLogs(15);

  return <SheetsSettingsPanel initialStatus={status} initialLogs={logs} />;
}
