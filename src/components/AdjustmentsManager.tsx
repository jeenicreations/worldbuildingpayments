"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  MinusCircle,
  PlusCircle,
  Scale,
  X,
  Clock,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { formatDateDisplay, formatINR, todayISO } from "@/lib/format";
import type { AdjustmentRecord, EmployeeRecord, SessionUser } from "@/lib/types";

interface AdjustmentsManagerProps {
  user: SessionUser;
  employees: EmployeeRecord[];
  initialAdjustments: AdjustmentRecord[];
}

export function AdjustmentsManager({
  user,
  employees,
  initialAdjustments,
}: AdjustmentsManagerProps) {
  const router = useRouter();
  const isAdmin = user.role === "admin";
  const [adjustments, setAdjustments] = useState<AdjustmentRecord[]>(initialAdjustments);
  const [type, setType] = useState<"plus" | "minus">("plus");
  const [employeeId, setEmployeeId] = useState(
    isAdmin ? employees[0]?.id || user.employeeId || "" : user.employeeId || ""
  );
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [adjustmentDate, setAdjustmentDate] = useState(todayISO());
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");

  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function refreshList() {
    const res = await fetch("/api/adjustments");
    if (res.ok) {
      const data = await res.json();
      setAdjustments(data.adjustments ?? []);
    }
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          employeeId: isAdmin ? employeeId : user.employeeId,
          amount: Number(amount),
          reason,
          adjustmentDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to save adjustment.");
        return;
      }

      setSuccessMsg(`${data.message} (${data.adjustment.adjustmentId})`);
      setAmount("");
      setReason("");
      await refreshList();
    } catch {
      setError("Network error while recording adjustment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(id: string, action: "approve" | "reject") {
    setError(null);
    setSuccessMsg(null);
    setReviewingId(id);

    try {
      const res = await fetch(`/api/adjustments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to update adjustment.");
        return;
      }
      setSuccessMsg(
        action === "approve"
          ? "Adjustment approved and synced."
          : "Adjustment request rejected."
      );
      await refreshList();
    } catch {
      setError("Network error while reviewing adjustment.");
    } finally {
      setReviewingId(null);
    }
  }

  const filtered = adjustments.filter((a) =>
    statusFilter === "all" ? true : a.status === statusFilter
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FCE4EC] text-[#E91E63]">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#2D2D34]">
              Plus & Minus Adjustment System
            </h1>
            <p className="text-sm text-[#5F6368]">
              {isAdmin
                ? "Record additions or deductions and approve employee-submitted requests. Previous records are never overwritten."
                : "Submit Plus (+) or Minus (-) adjustment requests. Employee-submitted adjustments require Admin approval."}
            </p>
          </div>
        </div>
      </div>

      {/* Form Card */}
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6">
        <div className="mb-5 grid grid-cols-2 gap-3 sm:max-w-md">
          <button
            type="button"
            onClick={() => setType("plus")}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
              type === "plus"
                ? "border-[#E91E63] bg-[#E91E63] text-white shadow-sm"
                : "border-[#FCE4EC] bg-[#FFF5F8] text-[#2D2D34] hover:border-[#E91E63]"
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            PLUS (+)
          </button>
          <button
            type="button"
            onClick={() => setType("minus")}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
              type === "minus"
                ? "border-[#E91E63] bg-[#E91E63] text-white shadow-sm"
                : "border-[#FCE4EC] bg-[#FFF5F8] text-[#2D2D34] hover:border-[#E91E63]"
            }`}
          >
            <MinusCircle className="h-4 w-4" />
            MINUS (-)
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
              Select Employee
            </label>
            {isAdmin ? (
              <select
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#E91E63]"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employeeCode})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                readOnly
                value={`${user.name}${user.employeeCode ? ` (${user.employeeCode})` : ""}`}
                className="w-full cursor-not-allowed rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-3.5 py-2.5 text-sm font-medium text-[#2D2D34]"
              />
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
              Amount (₹)
            </label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#E91E63]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
              Date
            </label>
            <input
              type="date"
              required
              value={adjustmentDate}
              onChange={(e) => setAdjustmentDate(e.target.value)}
              className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#E91E63]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
              Reason
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                type === "plus"
                  ? "e.g., Incentive or expense reimbursement"
                  : "e.g., Advance deduction or correction"
              }
              className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#E91E63]"
            />
          </div>

          <div className="flex items-center justify-between gap-4 sm:col-span-2 lg:col-span-4">
            <p className="text-xs text-[#5F6368]">
              {isAdmin
                ? "Admin-created adjustments are approved immediately and never overwrite earlier entries."
                : "Your submission will stay Pending until reviewed and approved by Admin."}
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="shrink-0 rounded-xl bg-[#E91E63] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#D81B60] disabled:opacity-60"
            >
              {submitting
                ? "Submitting..."
                : type === "plus"
                  ? "Save Plus (+)"
                  : "Save Minus (-)"}
            </button>
          </div>
        </form>
      </div>

      {/* History Table */}
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-[#2D2D34]">
              Adjustment History
            </h2>
            <p className="text-xs text-[#5F6368]">
              Complete immutable audit log of all Plus and Minus adjustments
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", "pending", "approved", "rejected"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  statusFilter === st
                    ? "bg-[#E91E63] text-white"
                    : "bg-[#FFF5F8] text-[#5F6368] hover:text-[#E91E63]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase tracking-wide text-[#5F6368]">
                <th className="rounded-l-xl px-4 py-3">Date & ID</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Created By</th>
                <th className="px-4 py-3">Status</th>
                {isAdmin && <th className="rounded-r-xl px-4 py-3 text-right">Approval</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 8 : 7}
                    className="px-4 py-8 text-center text-[#5F6368]"
                  >
                    No adjustment records match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((adj) => (
                  <tr key={adj.id} className="hover:bg-[#FFF5F8]/60">
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="text-[#2D2D34]">
                        {formatDateDisplay(adj.adjustmentDate)}
                      </div>
                      <div className="font-mono text-[11px] text-[#8C8C98]">
                        {adj.adjustmentId}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#2D2D34]">
                        {adj.employeeName}
                      </div>
                      <div className="text-xs text-[#5F6368]">{adj.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          adj.type === "plus"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {adj.type === "plus" ? "PLUS (+)" : "MINUS (-)"}
                      </span>
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-bold ${
                        adj.type === "plus" ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {adj.type === "plus" ? "+" : "-"}
                      {formatINR(adj.amount)}
                    </td>
                    <td className="px-4 py-3 text-[#2D2D34]">{adj.reason}</td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-[#2D2D34]">
                        {adj.createdByName}
                      </div>
                      {adj.approvedByName && (
                        <div className="text-[11px] text-[#5F6368]">
                          Reviewed: {adj.approvedByName}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {adj.status === "pending" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                          <Clock className="h-3 w-3" />
                          Pending
                        </span>
                      )}
                      {adj.status === "approved" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Approved
                        </span>
                      )}
                      {adj.status === "rejected" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          <XCircle className="h-3 w-3" />
                          Rejected
                        </span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {adj.status === "pending" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={reviewingId === adj.id}
                              onClick={() => handleReview(adj.id, "approve")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === adj.id}
                              onClick={() => handleReview(adj.id, "reject")}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#8C8C98]">Recorded</span>
                        )}
                      </td>
                    )}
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
