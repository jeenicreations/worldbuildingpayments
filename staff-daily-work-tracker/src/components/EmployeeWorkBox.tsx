"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LogOut, Send } from "lucide-react";

interface EmployeeWorkBoxProps {
  nickname: string;
  currentMonthLabel: string;
  initialTodayCount: number;
}

export function EmployeeWorkBox({
  nickname,
  currentMonthLabel,
  initialTodayCount,
}: EmployeeWorkBoxProps) {
  const router = useRouter();
  const [rawData, setRawData] = useState("");
  const [todayCount, setTodayCount] = useState(initialTodayCount);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : String(Date.now())
  );
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const pendingLineCount = rawData
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setConfirmation(null);

    if (pendingLineCount === 0) {
      setError("Please enter at least one valid business record.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawData, idempotencyKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit work.");
        setSubmitting(false);
        return;
      }

      setTodayCount(data.todayCount);
      setRawData("");
      setIdempotencyKey(
        typeof crypto !== "undefined" ? crypto.randomUUID() : String(Date.now())
      );
      setConfirmation(
        data.duplicatePrevented
          ? "Submission already recorded."
          : `Recorded ${data.addedCount} valid record${data.addedCount === 1 ? "" : "s"} at ${data.submissionTime}.`
      );
    } catch {
      setError("Network error. Please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-between px-4 py-5 sm:py-8">
      <div className="space-y-4">
        {/* Minimal Header */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Employee Nickname
            </div>
            <div className="text-lg font-bold text-slate-900">{nickname}</div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        {/* Current Month & Today's Submission Count */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Current Month
            </div>
            <div className="mt-1.5 text-lg font-bold text-slate-900">
              {currentMonthLabel}
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-600 bg-indigo-600 p-4 text-white shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-indigo-100">
              Today&apos;s Submission Count
            </div>
            <div className="mt-1.5 text-3xl font-bold leading-none">
              {todayCount}
            </div>
          </div>
        </div>

        {/* Daily Data Submission Box */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <label
            htmlFor="daily-data-box"
            className="block text-base font-bold text-slate-900"
          >
            Daily Data Submission Box
          </label>
          <p className="mt-1 text-sm text-slate-500">
            Enter one business record per line. Blank lines are ignored.
          </p>

          <textarea
            id="daily-data-box"
            rows={8}
            value={rawData}
            onChange={(e) => setRawData(e.target.value)}
            placeholder=""
            className="mt-3 w-full rounded-xl border border-slate-300 bg-white p-3.5 text-base leading-relaxed text-slate-900 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
          />

          <div className="mt-2 flex items-center justify-between text-sm text-slate-600">
            <span>Valid records ready:</span>
            <span className="font-bold text-indigo-600">{pendingLineCount}</span>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          {confirmation && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{confirmation}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-base font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Send className="h-5 w-5" />
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </form>
      </div>
    </div>
  );
}
