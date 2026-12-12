"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "verify" | "done">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRequestCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to send verification code.");
      } else {
        setMessage(data.message);
        if (data.devVerificationCode) {
          setDevCode(data.devVerificationCode);
        }
        setStep("verify");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not verify code.");
      } else {
        setStep("done");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#FFF5F8] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#FCE4EC] bg-white p-7 shadow-sm sm:p-9">
        <div className="mb-6">
          <BrandMark />
          <h1 className="mt-5 text-xl font-bold text-[#2D2D34]">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-[#5F6368]">
            Verify your registered email address to set a new password.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {message && step !== "done" && (
          <div className="mb-4 rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-4 py-3 text-sm text-[#2D2D34]">
            {message}
            {devCode && (
              <div className="mt-2 flex items-center gap-2 font-mono text-sm font-bold text-[#E91E63]">
                <ShieldCheck className="h-4 w-4" />
                Verification Code: {devCode}
              </div>
            )}
          </div>
        )}

        {step === "request" && (
          <form onSubmit={handleRequestCode} className="space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
              >
                Registered Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@worldbuildingstaff.com"
                  className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#D81B60] disabled:opacity-60"
            >
              {loading ? "Sending verification code..." : "Send Verification Code"}
            </button>
          </form>
        )}

        {step === "verify" && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
                6-Digit Verification Code
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2.5 pl-10 pr-4 text-sm tracking-widest outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#D81B60] disabled:opacity-60"
            >
              {loading ? "Updating Password..." : "Verify & Update Password"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FCE4EC] text-[#E91E63]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-[#2D2D34]">
              Your password has been updated and all previous sessions were cleared.
            </p>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#D81B60]"
            >
              Return to Login
            </Link>
          </div>
        )}

        <div className="mt-6 border-t border-[#FCE4EC] pt-4 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#E91E63] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Login
          </Link>
        </div>
      </div>
    </main>
  );
}
