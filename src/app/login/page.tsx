import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#FFF5F8] px-4 py-10">
      <LoginForm />
      <p className="mt-6 text-center text-xs text-[#5F6368]">
        © {new Date().getFullYear()} WORLD BUILDING STAFF. Protected Employee Payment System.
      </p>
    </main>
  );
}
