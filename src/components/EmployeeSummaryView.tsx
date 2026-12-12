import Link from "next/link";
import { ArrowLeft, FileSpreadsheet, FileText } from "lucide-react";
import { formatDateDisplay, formatINR } from "@/lib/format";
import type { AdjustmentRecord, EmployeeRecord, PaymentRecord } from "@/lib/types";

interface EmployeeSummaryViewProps {
  isAdmin: boolean;
  employee: EmployeeRecord & {
    totalPayments: number;
    totalPlus: number;
    totalMinus: number;
    netTotal: number;
    transactionCount: number;
  };
  payments: PaymentRecord[];
  adjustments: AdjustmentRecord[];
  dailyHistory: Array<{
    date: string;
    payments: number;
    plus: number;
    minus: number;
    net: number;
    count: number;
  }>;
  monthlyHistory: Array<{
    month: string;
    payments: number;
    plus: number;
    minus: number;
    net: number;
    count: number;
  }>;
}

export function EmployeeSummaryView({
  isAdmin,
  employee,
  payments,
  adjustments,
  dailyHistory,
  monthlyHistory,
}: EmployeeSummaryViewProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          {isAdmin && (
            <Link
              href="/dashboard/employees"
              className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-[#E91E63] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Employees
            </Link>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-[#2D2D34] sm:text-2xl">
              {employee.name}
            </h1>
            <span className="rounded-full bg-[#FCE4EC] px-3 py-0.5 font-mono text-xs font-semibold text-[#E91E63]">
              {employee.employeeCode}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                employee.status === "active"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {employee.status === "active" ? "Active" : "Inactive"}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#5F6368]">
            {employee.email} • Joined {formatDateDisplay(employee.joiningDate)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/reports?type=ledger&employeeId=${employee.id}&format=xlsx`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-3.5 py-2 text-xs font-semibold text-[#E91E63] hover:bg-[#FCE4EC]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel
          </a>
          <a
            href={`/api/reports?type=ledger&employeeId=${employee.id}&format=pdf`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E91E63] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#D81B60]"
          >
            <FileText className="h-4 w-4" />
            Export PDF
          </a>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Total Client Payments
          </div>
          <div className="mt-2 text-xl font-bold text-[#2D2D34]">
            {formatINR(employee.totalPayments)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Total Plus (+)
          </div>
          <div className="mt-2 text-xl font-bold text-emerald-700">
            +{formatINR(employee.totalPlus)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Total Minus (-)
          </div>
          <div className="mt-2 text-xl font-bold text-rose-600">
            -{formatINR(employee.totalMinus)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E91E63] bg-[#E91E63] p-4 text-white">
          <div className="text-xs font-semibold uppercase text-[#FCE4EC]">
            Final Net Total
          </div>
          <div className="mt-2 text-xl font-bold">
            {formatINR(employee.netTotal)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Transactions
          </div>
          <div className="mt-2 text-xl font-bold text-[#2D2D34]">
            {employee.transactionCount}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-4 py-2.5 text-xs font-medium text-[#5F6368]">
        Formula: <strong className="text-[#2D2D34]">Net Total</strong> = Client Payments (
        {formatINR(employee.totalPayments)}) + Plus Adjustments (
        {formatINR(employee.totalPlus)}) - Minus Adjustments (
        {formatINR(employee.totalMinus)}) ={" "}
        <strong className="text-[#E91E63]">{formatINR(employee.netTotal)}</strong>
      </div>

      {/* Daily & Monthly History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5">
          <h2 className="mb-3 text-base font-bold text-[#2D2D34]">
            Daily Payment History
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase text-[#5F6368]">
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5 text-right">Payments</th>
                  <th className="px-3 py-2.5 text-right">Plus / Minus</th>
                  <th className="px-3 py-2.5 text-right">Net Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FCE4EC]">
                {dailyHistory.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-[#5F6368]">
                      No daily history yet.
                    </td>
                  </tr>
                ) : (
                  dailyHistory.map((d) => (
                    <tr key={d.date}>
                      <td className="px-3 py-2.5 font-medium">
                        {formatDateDisplay(d.date)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatINR(d.payments)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs">
                        <span className="text-emerald-700">+{formatINR(d.plus)}</span>
                        {" / "}
                        <span className="text-rose-600">-{formatINR(d.minus)}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#E91E63]">
                        {formatINR(d.net)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5">
          <h2 className="mb-3 text-base font-bold text-[#2D2D34]">
            Monthly Payment History
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase text-[#5F6368]">
                  <th className="px-3 py-2.5">Month</th>
                  <th className="px-3 py-2.5 text-right">Payments</th>
                  <th className="px-3 py-2.5 text-right">Plus / Minus</th>
                  <th className="px-3 py-2.5 text-right">Net Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FCE4EC]">
                {monthlyHistory.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-[#5F6368]">
                      No monthly history yet.
                    </td>
                  </tr>
                ) : (
                  monthlyHistory.map((m) => (
                    <tr key={m.month}>
                      <td className="px-3 py-2.5 font-semibold">{m.month}</td>
                      <td className="px-3 py-2.5 text-right">
                        {formatINR(m.payments)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs">
                        <span className="text-emerald-700">+{formatINR(m.plus)}</span>
                        {" / "}
                        <span className="text-rose-600">-{formatINR(m.minus)}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#E91E63]">
                        {formatINR(m.net)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Detailed Payments & Adjustments */}
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5">
        <h2 className="mb-3 text-base font-bold text-[#2D2D34]">
          Recorded Client Payments ({payments.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase text-[#5F6368]">
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Transaction ID</th>
                <th className="px-3 py-2.5">Client Name</th>
                <th className="px-3 py-2.5">Description</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-[#5F6368]">
                    No payment entries recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {formatDateDisplay(p.paymentDate)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-[#E91E63]">
                      {p.transactionId}
                    </td>
                    <td className="px-3 py-2.5 font-medium">{p.clientName}</td>
                    <td className="px-3 py-2.5 text-[#5F6368]">{p.description}</td>
                    <td className="px-3 py-2.5 text-xs">{p.paymentType}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-bold">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5">
        <h2 className="mb-3 text-base font-bold text-[#2D2D34]">
          Adjustment History ({adjustments.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase text-[#5F6368]">
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Adjustment ID</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Reason</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {adjustments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-[#5F6368]">
                    No adjustments recorded yet.
                  </td>
                </tr>
              ) : (
                adjustments.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {formatDateDisplay(a.adjustmentDate)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-[#5F6368]">
                      {a.adjustmentId}
                    </td>
                    <td className="px-3 py-2.5 font-semibold uppercase text-xs">
                      {a.type}
                    </td>
                    <td className="px-3 py-2.5">{a.reason}</td>
                    <td className="px-3 py-2.5 uppercase text-xs font-semibold">
                      {a.status}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-2.5 text-right font-bold ${
                        a.type === "plus" ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {a.type === "plus" ? "+" : "-"}
                      {formatINR(a.amount)}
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
