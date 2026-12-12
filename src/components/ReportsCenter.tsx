"use client";

import { useEffect, useState, useCallback } from "react";
import { BarChart3, Download, FileSpreadsheet, FileText } from "lucide-react";
import type { EmployeeRecord } from "@/lib/types";
import type { ReportTable, ReportType } from "@/lib/reports";

const REPORT_TABS: Array<{ id: ReportType; label: string }> = [
  { id: "daily", label: "Daily Collection" },
  { id: "weekly", label: "Weekly Collection" },
  { id: "monthly", label: "Monthly Collection" },
  { id: "employee", label: "Employee-wise" },
  { id: "client", label: "Client-wise" },
  { id: "adjustments", label: "Plus/Minus Adjustments" },
];

export function ReportsCenter({
  initialReport,
  employees,
}: {
  initialReport: ReportTable;
  employees: EmployeeRecord[];
}) {
  const [reportType, setReportType] = useState<ReportType>("daily");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [report, setReport] = useState<ReportTable>(initialReport);
  const [loading, setLoading] = useState(false);

  const buildParams = useCallback(
    (format: string) => {
      const sp = new URLSearchParams();
      sp.set("type", reportType);
      sp.set("format", format);
      if (fromDate) sp.set("fromDate", fromDate);
      if (toDate) sp.set("toDate", toDate);
      if (employeeId) sp.set("employeeId", employeeId);
      return sp.toString();
    },
    [reportType, fromDate, toDate, employeeId]
  );

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/reports?${buildParams("json")}`);
        if (res.ok && active) {
          const data = await res.json();
          if (data.report) setReport(data.report);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [buildParams]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FCE4EC] text-[#E91E63]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#2D2D34]">
              Reports & Analytics
            </h1>
            <p className="text-sm text-[#5F6368]">
              Generate company collection reports and download formatted Excel or PDF files.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/reports?${buildParams("xlsx")}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E91E63] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#D81B60]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Download Excel
          </a>
          <a
            href={`/api/reports?${buildParams("pdf")}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E91E63] bg-[#FFF5F8] px-4 py-2 text-xs font-semibold text-[#E91E63] hover:bg-[#FCE4EC]"
          >
            <FileText className="h-4 w-4" />
            Download PDF
          </a>
          <a
            href={`/api/reports?${buildParams("csv")}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#2D2D34] hover:border-[#E91E63]"
          >
            <Download className="h-4 w-4" />
            CSV
          </a>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setReportType(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              reportType === tab.id
                ? "bg-[#E91E63] text-white shadow-sm"
                : "border border-[#FCE4EC] bg-white text-[#2D2D34] hover:border-[#E91E63] hover:text-[#E91E63]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-[#FCE4EC] bg-white p-4 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#5F6368]">
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#5F6368]">
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#5F6368]">
            Employee (Optional)
          </label>
          <select
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
          >
            <option value="">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.employeeCode})
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setFromDate("");
              setToDate("");
              setEmployeeId("");
            }}
            className="w-full rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-3 py-2 text-sm font-semibold text-[#E91E63] hover:bg-[#FCE4EC]"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {report.totalsSummary.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-[#FCE4EC] bg-white p-4"
          >
            <div className="text-xs font-semibold uppercase text-[#5F6368]">
              {item.label}
            </div>
            <div className="mt-1.5 text-lg font-bold text-[#E91E63]">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Report Data Table */}
      <div className="overflow-hidden rounded-2xl border border-[#FCE4EC] bg-white">
        <div className="border-b border-[#FCE4EC] px-5 py-4">
          <h2 className="text-base font-bold text-[#2D2D34]">{report.title}</h2>
          <p className="text-xs text-[#5F6368]">{report.subtitle}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase tracking-wide text-[#5F6368]">
                {report.columns.map((col) => (
                  <th key={col} className="px-4 py-3">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {loading && report.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={report.columns.length}
                    className="px-4 py-8 text-center text-[#5F6368]"
                  >
                    Generating report...
                  </td>
                </tr>
              ) : report.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={report.columns.length}
                    className="px-4 py-8 text-center text-[#5F6368]"
                  >
                    No records found for this report criteria.
                  </td>
                </tr>
              ) : (
                report.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#FFF5F8]/60">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-3 text-[#2D2D34]">
                        {String(cell)}
                      </td>
                    ))}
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
