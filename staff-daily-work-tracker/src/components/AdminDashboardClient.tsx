"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  KeyRound,
  LogOut,
  Power,
  UserPlus,
  Users,
  FileText,
  X,
} from "lucide-react";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

interface EmployeeOverviewRow {
  id: string;
  username: string;
  nickname: string;
  isActive: boolean;
  dailySubmissions: number;
  monthlySubmissions: number;
  totalSubmissions: number;
  activeDays: number;
  monthlyPerformance: string;
}

interface ReportDayRow {
  isoDate: string;
  label: string;
  dailySubmissions: number | null;
  total: number | null;
}

interface AdminDashboardClientProps {
  initialYear: number;
  initialMonth: number;
  initialOverview: {
    employees: EmployeeOverviewRow[];
    companyDailyTotal: number;
    companyMonthlyTotal: number;
    companyAllTimeTotal: number;
  };
  initialAllDaysReport: ReportDayRow[];
}

export function AdminDashboardClient({
  initialYear,
  initialMonth,
  initialOverview,
  initialAllDaysReport,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "report" | "employees">("overview");
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [overview, setOverview] = useState(initialOverview);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [reportDays, setReportDays] = useState<ReportDayRow[]>(initialAllDaysReport);
  const [reportMonthlyTotal, setReportMonthlyTotal] = useState(
    initialOverview.companyMonthlyTotal
  );
  const [reportTitle, setReportTitle] = useState("All Employees Together");

  // Add Employee form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newNickname, setNewNickname] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Change Password modal
  const [pwTarget, setPwTarget] = useState<EmployeeOverviewRow | null>(null);
  const [pwValue, setPwValue] = useState("");

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (nextYear: number, nextMonth: number, nextEmpId: string) => {
      const ovRes = await fetch(
        `/api/admin/employees?year=${nextYear}&month=${nextMonth}`
      );
      if (ovRes.ok) {
        const ovData = await ovRes.json();
        setOverview({
          employees: ovData.employees ?? [],
          companyDailyTotal: ovData.companyDailyTotal ?? 0,
          companyMonthlyTotal: ovData.companyMonthlyTotal ?? 0,
          companyAllTimeTotal: ovData.companyAllTimeTotal ?? 0,
        });
      }

      const repUrl = nextEmpId
        ? `/api/admin/reports?year=${nextYear}&month=${nextMonth}&employeeId=${encodeURIComponent(nextEmpId)}`
        : `/api/admin/reports?year=${nextYear}&month=${nextMonth}`;
      const repRes = await fetch(repUrl);
      if (repRes.ok) {
        const repData = await repRes.json();
        if (repData.mode === "single") {
          setReportDays(repData.report.days ?? []);
          setReportMonthlyTotal(repData.report.totalMonthlySubmissions ?? 0);
          setReportTitle(repData.report.employee.nickname);
        } else {
          setReportDays(repData.report.days ?? []);
          setReportMonthlyTotal(repData.report.companyMonthlyTotal ?? 0);
          setReportTitle("All Employees Together");
        }
      }
    },
    []
  );

  async function handleMonthChange(nextMonth: number) {
    setMonth(nextMonth);
    await loadData(year, nextMonth, selectedEmployeeId);
  }

  async function handleYearChange(nextYear: number) {
    setYear(nextYear);
    await loadData(nextYear, month, selectedEmployeeId);
  }

  async function handleSelectEmployeeForReport(empId: string) {
    setSelectedEmployeeId(empId);
    setTab("report");
    await loadData(year, month, empId);
  }

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: newNickname,
          username: newUsername,
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add employee.");
        return;
      }
      setNewNickname("");
      setNewUsername("");
      setNewPassword("");
      setShowAddForm(false);
      setFeedback(`Added employee "${data.employee.nickname}".`);
      await loadData(year, month, selectedEmployeeId);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(emp: EmployeeOverviewRow) {
    setError(null);
    setFeedback(null);
    const res = await fetch(`/api/admin/employees/${emp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !emp.isActive }),
    });
    if (res.ok) {
      setFeedback(
        `${emp.nickname} is now ${!emp.isActive ? "Active" : "Deactivated"}.`
      );
      await loadData(year, month, selectedEmployeeId);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!pwTarget) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/employees/${pwTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pwValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to change password.");
        return;
      }
      setFeedback(`Password updated for ${pwTarget.nickname}.`);
      setPwTarget(null);
      setPwValue("");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
      {/* Top Bar */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-xs sm:px-6">
        <div>
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
            STAFF DAILY WORK TRACKER
          </h1>
          <p className="text-sm text-slate-500">Admin Dashboard</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </header>

      {/* Navigation Tabs */}
      <nav className="mb-5 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setTab("overview")}
          className={`min-h-[46px] rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
            tab === "overview"
              ? "bg-indigo-600 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Overview
        </button>
        <button
          type="button"
          onClick={() => setTab("report")}
          className={`min-h-[46px] rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
            tab === "report"
              ? "bg-indigo-600 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Monthly Report
        </button>
        <button
          type="button"
          onClick={() => setTab("employees")}
          className={`min-h-[46px] rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
            tab === "employees"
              ? "bg-indigo-600 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Employees
        </button>
      </nav>

      {/* Month & Year Selector */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Calendar className="h-4 w-4 text-indigo-600" />
          <span>Selected Month:</span>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Select month"
            value={month}
            onChange={(e) => handleMonthChange(Number(e.target.value))}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-600"
          >
            {MONTHS.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={year}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-600"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {feedback}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold uppercase text-slate-500">
                Today&apos;s Company Submissions
              </div>
              <div className="mt-1.5 text-3xl font-bold text-slate-900">
                {overview.companyDailyTotal}
              </div>
            </div>
            <div className="rounded-2xl border border-indigo-600 bg-indigo-600 p-4 text-white shadow-xs">
              <div className="text-xs font-semibold uppercase text-indigo-100">
                Company Monthly Total ({MONTHS[month - 1]})
              </div>
              <div className="mt-1.5 text-3xl font-bold">
                {overview.companyMonthlyTotal}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold uppercase text-slate-500">
                Total All-Time Submissions
              </div>
              <div className="mt-1.5 text-3xl font-bold text-slate-900">
                {overview.companyAllTimeTotal}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5">
              <h2 className="text-base font-bold text-slate-900">
                All Employees ({overview.employees.length})
              </h2>
              <button
                type="button"
                onClick={() => handleSelectEmployeeForReport("")}
                className="text-sm font-semibold text-indigo-600 hover:underline"
              >
                Combined Report
              </button>
            </div>

            {overview.employees.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-base font-medium text-slate-600">
                  No employees added yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTab("employees");
                    setShowAddForm(true);
                  }}
                  className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <UserPlus className="h-4 w-4" />
                  Add First Employee
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <th className="px-4 py-3">Employee Nickname</th>
                      <th className="px-4 py-3 text-right">Daily Submissions</th>
                      <th className="px-4 py-3 text-right">Monthly Submissions</th>
                      <th className="px-4 py-3 text-right">Total Submissions</th>
                      <th className="px-4 py-3">Monthly Performance</th>
                      <th className="px-4 py-3 text-right">Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {overview.employees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {emp.nickname}
                          {!emp.isActive && (
                            <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {emp.dailySubmissions}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-indigo-600">
                          {emp.monthlySubmissions}
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {emp.totalSubmissions}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {emp.monthlyPerformance}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectEmployeeForReport(emp.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MONTHLY REPORT */}
      {tab === "report" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monthly Report: {reportTitle}
              </h2>
              <p className="text-sm text-slate-500">
                {MONTHS[month - 1]} {year}
              </p>
            </div>

            <select
              aria-label="Filter report by employee"
              value={selectedEmployeeId}
              onChange={(e) => handleSelectEmployeeForReport(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-600 sm:w-auto"
            >
              <option value="">All Employees Together</option>
              {overview.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nickname}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Daily Submissions</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportDays.map((day) => (
                    <tr key={day.isoDate} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {day.label}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-700">
                        {day.dailySubmissions !== null ? day.dailySubmissions : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                        {day.total !== null ? day.total : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-indigo-50">
                    <td
                      colSpan={2}
                      className="px-4 py-3.5 text-sm font-bold uppercase text-indigo-900"
                    >
                      TOTAL MONTHLY SUBMISSIONS:
                    </td>
                    <td className="px-4 py-3.5 text-right text-xl font-bold text-indigo-700">
                      {reportMonthlyTotal}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EMPLOYEES MANAGEMENT */}
      {tab === "employees" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">
                Employee Accounts ({overview.employees.length})
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <UserPlus className="h-4 w-4" />
              Add Employee
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddEmployee}
              className="space-y-4 rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Create Employee Account
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Unique Nickname
                  </label>
                  <input
                    type="text"
                    required
                    value={newNickname}
                    onChange={(e) => setNewNickname(e.target.value)}
                    placeholder="Assign nickname"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="Assign username"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Set password"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {busy ? "Creating..." : "Save Employee"}
              </button>
            </form>
          )}

          <div className="space-y-3">
            {overview.employees.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
                No employee accounts created yet.
              </div>
            ) : (
              overview.employees.map((emp) => (
                <div
                  key={emp.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {emp.nickname}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          emp.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {emp.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div className="text-sm text-slate-500">
                      Username: {emp.username}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectEmployeeForReport(emp.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View Report
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPwTarget(emp);
                        setPwValue("");
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Change Password
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(emp)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {emp.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {pwTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleChangePassword}
            className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Change Password: {pwTarget.nickname}
              </h3>
              <button
                type="button"
                onClick={() => setPwTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="password"
              required
              minLength={4}
              value={pwValue}
              onChange={(e) => setPwValue(e.target.value)}
              placeholder="Enter new password"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base outline-none focus:border-indigo-600"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Update
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
