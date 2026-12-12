import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  IndianRupee,
  PlusCircle,
  Scale,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { formatDateDisplay, formatINR } from "@/lib/format";
import {
  getDashboardSummary,
  getEmployees,
  getLedgerRows,
  getMonthlyStats,
} from "@/lib/queries";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const isAdmin = user.role === "admin";
  const summary = getDashboardSummary(user);
  const recentLedger = getLedgerRows({
    employeeId: isAdmin ? undefined : user.employeeId || "__none__",
    sortBy: "date_desc",
  }).slice(0, 8);
  const monthlyStats = getMonthlyStats(isAdmin ? undefined : user.employeeId || undefined);
  const maxMonthlyVal = Math.max(
    1,
    ...monthlyStats.map((m) => Math.max(m.payments, m.net))
  );
  const employees = isAdmin ? getEmployees().slice(0, 5) : [];

  const cards = isAdmin
    ? [
        {
          title: "Total Employees",
          value: String(summary.totalEmployees),
          sub: `${summary.activeEmployees} active accounts`,
          icon: Users,
          highlight: false,
        },
        {
          title: "Total Client Payments",
          value: formatINR(summary.totalClientPayments),
          sub: `${summary.transactionCount} payment entries`,
          icon: IndianRupee,
          highlight: false,
        },
        {
          title: "Collected Today",
          value: formatINR(summary.totalPaymentsToday),
          sub: "Today's client receipts",
          icon: Clock,
          highlight: false,
        },
        {
          title: "Payments This Month",
          value: formatINR(summary.totalPaymentsThisMonth),
          sub: "Current calendar month",
          icon: CalendarDays,
          highlight: false,
        },
        {
          title: "Total Adjustments",
          value: `${summary.totalAdjustmentsNet >= 0 ? "+" : "-"}${formatINR(
            Math.abs(summary.totalAdjustmentsNet)
          )}`,
          sub: `+${formatINR(summary.totalPlusAdjustments)} / -${formatINR(
            summary.totalMinusAdjustments
          )}`,
          icon: Scale,
          highlight: false,
        },
        {
          title: "Net Total Collections",
          value: formatINR(summary.netTotalCollections),
          sub: "Payments + Plus - Minus",
          icon: Wallet,
          highlight: true,
        },
      ]
    : [
        {
          title: "My Client Payments",
          value: formatINR(summary.totalClientPayments),
          sub: `${summary.transactionCount} recorded transactions`,
          icon: IndianRupee,
          highlight: false,
        },
        {
          title: "Collected Today",
          value: formatINR(summary.totalPaymentsToday),
          sub: "Your collections today",
          icon: Clock,
          highlight: false,
        },
        {
          title: "This Month",
          value: formatINR(summary.totalPaymentsThisMonth),
          sub: "Your monthly collections",
          icon: CalendarDays,
          highlight: false,
        },
        {
          title: "Approved Adjustments",
          value: `${summary.totalAdjustmentsNet >= 0 ? "+" : "-"}${formatINR(
            Math.abs(summary.totalAdjustmentsNet)
          )}`,
          sub: `${summary.pendingAdjustmentsCount} pending admin approval`,
          icon: Scale,
          highlight: false,
        },
        {
          title: "My Net Total",
          value: formatINR(summary.netTotalCollections),
          sub: "Payments + Plus - Minus",
          icon: Wallet,
          highlight: true,
        },
      ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-xl font-bold text-[#2D2D34] sm:text-2xl">
            {isAdmin ? "Admin Dashboard" : `Welcome, ${user.name}`}
          </h1>
          <p className="mt-1 text-sm text-[#5F6368]">
            {isAdmin
              ? "Company-wide client collections, approved adjustments, and employee tracking."
              : "Record client payments, track your daily/monthly collections, and view your net total."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/dashboard/payments/new"
            className="inline-flex items-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#D81B60]"
          >
            <PlusCircle className="h-4 w-4" />
            Record Payment
          </Link>
          {isAdmin && summary.pendingAdjustmentsCount > 0 && (
            <Link
              href="/dashboard/adjustments"
              className="inline-flex items-center gap-2 rounded-xl border border-[#E91E63] bg-[#FFF5F8] px-4 py-2.5 text-sm font-semibold text-[#E91E63] transition hover:bg-[#FCE4EC]"
            >
              <CheckCircle2 className="h-4 w-4" />
              {summary.pendingAdjustmentsCount} Pending Approval
            </Link>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div
        className={`grid gap-4 sm:grid-cols-2 ${
          isAdmin ? "xl:grid-cols-3" : "xl:grid-cols-3"
        }`}
      >
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className={`rounded-2xl border p-5 shadow-xs ${
                card.highlight
                  ? "border-[#E91E63] bg-[#E91E63] text-white"
                  : "border-[#FCE4EC] bg-white text-[#2D2D34]"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p
                    className={`text-xs font-semibold uppercase tracking-wide ${
                      card.highlight ? "text-[#FCE4EC]" : "text-[#5F6368]"
                    }`}
                  >
                    {card.title}
                  </p>
                  <p className="mt-2 text-2xl font-bold tracking-tight">
                    {card.value}
                  </p>
                </div>
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    card.highlight
                      ? "bg-white/20 text-white"
                      : "bg-[#FCE4EC] text-[#E91E63]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p
                className={`mt-2 text-xs ${
                  card.highlight ? "text-[#FFF5F8]" : "text-[#5F6368]"
                }`}
              >
                {card.sub}
              </p>
            </div>
          );
        })}
      </div>

      {/* Payment Statistics & Employee Snapshot */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div
          className={`rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6 ${
            isAdmin ? "lg:col-span-2" : "lg:col-span-3"
          }`}
        >
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#E91E63]" />
              <h2 className="text-base font-bold text-[#2D2D34]">
                Monthly Collection Statistics
              </h2>
            </div>
            <Link
              href={isAdmin ? "/dashboard/reports" : "/dashboard/my-summary"}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91E63] hover:underline"
            >
              Full Breakdown
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {monthlyStats.length === 0 ? (
            <div className="rounded-xl bg-[#FFF5F8] p-6 text-center text-sm text-[#5F6368]">
              No payment statistics available yet.
            </div>
          ) : (
            <div className="space-y-4">
              {monthlyStats.map((m) => {
                const widthPct = Math.max(
                  6,
                  Math.round((Math.max(0, m.net) / maxMonthlyVal) * 100)
                );
                return (
                  <div key={m.month} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#2D2D34]">{m.month}</span>
                      <div className="flex items-center gap-4 text-xs text-[#5F6368]">
                        <span>Payments: {formatINR(m.payments)}</span>
                        <span className="font-bold text-[#E91E63]">
                          Net: {formatINR(m.net)}
                        </span>
                      </div>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-[#FFF5F8]">
                      <div
                        className="h-full rounded-full bg-[#E91E63]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {isAdmin && (
          <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D2D34]">
                Staff Collections
              </h2>
              <Link
                href="/dashboard/employees"
                className="text-xs font-semibold text-[#E91E63] hover:underline"
              >
                Manage All
              </Link>
            </div>
            <div className="space-y-3">
              {employees.map((emp) => (
                <Link
                  key={emp.id}
                  href={`/dashboard/employees/${emp.id}`}
                  className="flex items-center justify-between rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-3.5 py-2.5 transition hover:border-[#E91E63]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#2D2D34]">
                      {emp.name}
                    </div>
                    <div className="text-xs text-[#5F6368]">
                      {emp.employeeCode} • {emp.transactionCount ?? 0} txns
                    </div>
                  </div>
                  <div className="text-right text-sm font-bold text-[#E91E63]">
                    {formatINR(emp.netTotal ?? 0)}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recent Transactions */}
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#2D2D34]">
              Recent Transactions
            </h2>
            <p className="text-xs text-[#5F6368]">
              Latest client payment collections and approved adjustments
            </p>
          </div>
          <Link
            href="/dashboard/payments"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91E63] hover:underline"
          >
            View Payment Table
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase tracking-wide text-[#5F6368]">
                <th className="rounded-l-xl px-4 py-3">Date</th>
                <th className="px-4 py-3">Employee Name</th>
                <th className="px-4 py-3">Client / Reason</th>
                <th className="px-4 py-3 text-right">Payment</th>
                <th className="px-4 py-3 text-right">Plus</th>
                <th className="px-4 py-3 text-right">Minus</th>
                <th className="rounded-r-xl px-4 py-3 text-right">Net Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {recentLedger.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#5F6368]">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                recentLedger.map((row) => (
                  <tr key={row.rowId} className="hover:bg-[#FFF5F8]/60">
                    <td className="whitespace-nowrap px-4 py-3 text-[#5F6368]">
                      {formatDateDisplay(row.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#2D2D34]">
                      {isAdmin ? (
                        <Link
                          href={`/dashboard/employees/${row.employeeId}`}
                          className="hover:text-[#E91E63] hover:underline"
                        >
                          {row.employeeName}
                        </Link>
                      ) : (
                        row.employeeName
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#2D2D34]">
                      <div>{row.clientName}</div>
                      <div className="text-xs text-[#5F6368]">
                        {row.referenceId} • {row.paymentType}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-[#2D2D34]">
                      {row.paymentAmount > 0 ? formatINR(row.paymentAmount) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-emerald-700">
                      {row.plusAmount > 0 ? `+${formatINR(row.plusAmount)}` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-rose-600">
                      {row.minusAmount > 0 ? `-${formatINR(row.minusAmount)}` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-[#E91E63]">
                      {row.netImpact >= 0
                        ? formatINR(row.netImpact)
                        : `-${formatINR(Math.abs(row.netImpact))}`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
