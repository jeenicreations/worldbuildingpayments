"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, LogIn, ShieldCheck } from "lucide-react";
import { BrandMark } from "./BrandMark";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed. Please check your credentials.");
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  function fillDemo(role: "admin" | "employee") {
    if (role === "admin") {
      setEmail("a@gmail.com");
      setPassword("9999");
    } else {
      setEmail("aarav@worldbuildingstaff.com");
      setPassword("Staff@1234");
    }
    setError(null);
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-[#FCE4EC] bg-white p-7 shadow-sm sm:p-9">
      <div className="mb-7 flex flex-col items-start gap-2">
        <BrandMark />
        <h1 className="mt-3 text-xl font-bold text-[#2D2D34]">
          Sign in to your account
        </h1>
        <p className="text-sm text-[#5F6368]">
          Enter your company email and password to access the payment portal.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@worldbuildingstaff.com"
              className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2.5 pl-10 pr-4 text-sm text-[#2D2D34] outline-none transition focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2.5 pl-10 pr-11 text-sm text-[#2D2D34] outline-none transition focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#5F6368] hover:bg-[#FFF5F8] hover:text-[#E91E63]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#5F6368]">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-[#E5D4DC] accent-[#E91E63]"
            />
            Remember Me
          </label>

          <Link
            href="/forgot-password"
            className="text-sm font-medium text-[#E91E63] hover:underline"
          >
            Forgot Password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#D81B60] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" />
          {loading ? "Signing in..." : "Login"}
        </button>
      </form>

      <div className="mt-6 rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] p-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#E91E63]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Quick Demo Access
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => fillDemo("admin")}
            className="rounded-lg border border-[#FCE4EC] bg-white px-3 py-2 text-left text-xs transition hover:border-[#E91E63]"
          >
            <div className="font-semibold text-[#2D2D34]">Admin Account</div>
            <div className="truncate text-[#5F6368]">a@gmail.com</div>
          </button>
          <button
            type="button"
            onClick={() => fillDemo("employee")}
            className="rounded-lg border border-[#FCE4EC] bg-white px-3 py-2 text-left text-xs transition hover:border-[#E91E63]"
          >
            <div className="font-semibold text-[#2D2D34]">Employee Account</div>
            <div className="truncate text-[#5F6368]">aarav@worldbuildingstaff.com</div>
          </button>
        </div>
      </div>
    </div>
  );
}
