"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  PlusCircle,
  Search,
  ArrowUpDown,
} from "lucide-react";
import { formatDateDisplay, formatINR } from "@/lib/format";
import type { LedgerRow, UserRole } from "@/lib/types";

interface PaymentLedgerTableProps {
  initialRows: LedgerRow[];
  role: UserRole;
}

export function PaymentLedgerTable({
  initialRows,
  role,
}: PaymentLedgerTableProps) {
  const isAdmin = role === "admin";
  const [rows, setRows] = useState<LedgerRow[]>(initialRows);
  const [searchEmployee, setSearchEmployee] = useState("");
  const [searchClient, setSearchClient] = useState("");
  const [date, setDate] = useState("");
  const [month, setMonth] = useState("");
  const [sortBy, setSortBy] = useState<
    "date_desc" | "date_asc" | "amount_desc" | "amount_asc"
  >("date_desc");
  const [loading, setLoading] = useState(false);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    params.set("view", "ledger");
    if (isAdmin && searchEmployee.trim()) {
      params.set("searchEmployee", searchEmployee.trim());
    }
    if (searchClient.trim()) params.set("searchClient", searchClient.trim());
    if (date) params.set("date", date);
    if (month) params.set("month", month);
    params.set("sortBy", sortBy);
    return params.toString();
  }, [isAdmin, searchEmployee, searchClient, date, month, sortBy]);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString();
      const res = await fetch(`/api/payments?${qs}`);
      if (res.ok) {
        const data = await res.json();
        setRows(data.rows ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRows();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchRows]);

  function clearFilters() {
    setSearchEmployee("");
    setSearchClient("");
    setDate("");
    setMonth("");
    setSortBy("date_desc");
  }

  function exportUrl(format: "xlsx" | "csv" | "pdf") {
    const params = new URLSearchParams(buildQueryString());
    params.set("type", "ledger");
    params.set("format", format);
    return `/api/reports?${params.toString()}`;
  }

  const totalPayments = rows.reduce((s, r) => s + r.paymentAmount, 0);
  const totalPlus = rows.reduce((s, r) => s + r.plusAmount, 0);
  const totalMinus = rows.reduce((s, r) => s + r.minusAmount, 0);
  const totalNet = totalPayments + totalPlus - totalMinus;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-xl font-bold text-[#2D2D34]">
            {isAdmin ? "Employee Payment Table" : "My Payment Table"}
          </h1>
          <p className="mt-1 text-sm text-[#5F6368]">
            Search, filter, sort, and export client payments alongside approved Plus/Minus adjustments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={exportUrl("xlsx")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-3.5 py-2 text-xs font-semibold text-[#E91E63] transition hover:bg-[#FCE4EC]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </a>
          <a
            href={exportUrl("csv")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCE4EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#2D2D34] transition hover:border-[#E91E63] hover:text-[#E91E63]"
          >
            <Download className="h-4 w-4" />
            CSV
          </a>
          <a
            href={exportUrl("pdf")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCE4EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#2D2D34] transition hover:border-[#E91E63] hover:text-[#E91E63]"
          >
            <FileText className="h-4 w-4" />
            PDF
          </a>
          <Link
            href="/dashboard/payments/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E91E63] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#D81B60]"
          >
            <PlusCircle className="h-4 w-4" />
            Add Payment
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#E91E63]">
            <Filter className="h-3.5 w-3.5" />
            Search & Filters
          </span>
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-medium text-[#5F6368] hover:text-[#E91E63]"
          >
            Reset Filters
          </button>
        </div>

        <div
          className={`grid gap-3 sm:grid-cols-2 ${
            isAdmin ? "lg:grid-cols-5" : "lg:grid-cols-4"
          }`}
        >
          {isAdmin && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
              <input
                type="text"
                value={searchEmployee}
                onChange={(e) => setSearchEmployee(e.target.value)}
                placeholder="Search employee..."
                className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#E91E63]"
              />
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
            <input
              type="text"
              value={searchClient}
              onChange={(e) => setSearchClient(e.target.value)}
              placeholder="Search client or ID..."
              className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#E91E63]"
            />
          </div>

          <input
            type="date"
            aria-label="Filter by date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (e.target.value) setMonth("");
            }}
            className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
          />

          <input
            type="month"
            aria-label="Filter by month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              if (e.target.value) setDate("");
            }}
            className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
          />

          <div className="relative">
            <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
            <select
              aria-label="Sort ledger"
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as
                    | "date_desc"
                    | "date_asc"
                    | "amount_desc"
                    | "amount_asc"
                )
              }
              className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#E91E63]"
            >
              <option value="date_desc">Newest Date</option>
              <option value="date_asc">Oldest Date</option>
              <option value="amount_desc">Amount: High to Low</option>
              <option value="amount_asc">Amount: Low to High</option>
            </select>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-2xl border border-[#FCE4EC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase tracking-wide text-[#5F6368]">
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5">Employee Name</th>
                <th className="px-4 py-3.5">Client Name</th>
                <th className="px-4 py-3.5 text-right">Payment</th>
                <th className="px-4 py-3.5 text-right">Plus</th>
                <th className="px-4 py-3.5 text-right">Minus</th>
                <th className="px-4 py-3.5 text-right">Net Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#5F6368]">
                    Loading payment records...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#5F6368]">
                    No matching payment or adjustment records found.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.rowId} className="hover:bg-[#FFF5F8]/60">
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#5F6368]">
                      <div>{formatDateDisplay(row.date)}</div>
                      <div className="font-mono text-[11px] text-[#8C8C98]">
                        {row.referenceId}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {isAdmin ? (
                        <Link
                          href={`/dashboard/employees/${row.employeeId}`}
                          className="font-semibold text-[#2D2D34] hover:text-[#E91E63] hover:underline"
                        >
                          {row.employeeName}
                        </Link>
                      ) : (
                        <span className="font-semibold text-[#2D2D34]">
                          {row.employeeName}
                        </span>
                      )}
                      <div className="text-xs text-[#5F6368]">{row.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#2D2D34]">
                        {row.clientName}
                      </div>
                      <div className="text-xs text-[#5F6368]">
                        {row.paymentType}
                        {row.description && row.kind === "payment"
                          ? ` • ${row.description}`
                          : ""}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-[#2D2D34]">
                      {row.paymentAmount > 0 ? formatINR(row.paymentAmount) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-emerald-700">
                      {row.plusAmount > 0 ? `+${formatINR(row.plusAmount)}` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-rose-600">
                      {row.minusAmount > 0 ? `-${formatINR(row.minusAmount)}` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-[#E91E63]">
                      {row.netImpact >= 0
                        ? formatINR(row.netImpact)
                        : `-${formatINR(Math.abs(row.netImpact))}`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-[#FCE4EC] bg-[#FFF5F8] font-bold text-[#2D2D34]">
                  <td colSpan={3} className="px-4 py-3.5 text-xs uppercase tracking-wide">
                    Filtered Totals ({rows.length} entries)
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    {formatINR(totalPayments)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right text-emerald-700">
                    +{formatINR(totalPlus)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right text-rose-600">
                    -{formatINR(totalMinus)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right text-[#E91E63]">
                    {totalNet >= 0
                      ? formatINR(totalNet)
                      : `-${formatINR(Math.abs(totalNet))}`}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
