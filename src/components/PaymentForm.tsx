"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, Save, ArrowRight } from "lucide-react";
import { todayISO } from "@/lib/format";
import type { EmployeeRecord, PaymentType, SessionUser } from "@/lib/types";

const PAYMENT_TYPES: PaymentType[] = [
  "Client Payment Received",
  "Cash",
  "UPI",
  "Bank Transfer",
  "Other",
];

interface PaymentFormProps {
  user: SessionUser;
  employees: EmployeeRecord[];
}

export function PaymentForm({ user, employees }: PaymentFormProps) {
  const isAdmin = user.role === "admin";
  const [employeeId, setEmployeeId] = useState(
    user.employeeId || employees[0]?.id || ""
  );
  const [clientName, setClientName] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentType, setPaymentType] = useState<PaymentType>(
    "Client Payment Received"
  );
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : String(Date.now())
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    transactionId: string;
    sheetsSyncStatus: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);

    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: isAdmin ? employeeId : user.employeeId,
          clientName,
          paymentDate,
          description,
          amount: Number(amount),
          paymentType,
          notes,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save payment.");
        setSaving(false);
        return;
      }

      setSuccess({
        transactionId: data.payment.transactionId,
        sheetsSyncStatus: data.payment.sheetsSyncStatus,
      });
      setClientName("");
      setDescription("");
      setAmount("");
      setNotes("");
      setIdempotencyKey(
        typeof crypto !== "undefined" ? crypto.randomUUID() : String(Date.now())
      );
    } catch {
      setError("Network error while saving payment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FCE4EC] text-[#E91E63]">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#2D2D34]">
              Record Client Payment
            </h1>
            <p className="text-sm text-[#5F6368]">
              Every payment is saved with a unique Transaction ID and synced to Google Sheets.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Payment Saved Successfully
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span>
                Transaction ID:{" "}
                <strong className="font-mono">{success.transactionId}</strong>
              </span>
              <span>
                Google Sheets:{" "}
                <strong className="uppercase">{success.sheetsSyncStatus}</strong>
              </span>
            </div>
            <div className="mt-3">
              <Link
                href="/dashboard/payments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91E63] hover:underline"
              >
                View in Payment Table
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#2D2D34]">
                Employee Name
              </label>
              {isAdmin ? (
                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm text-[#2D2D34] outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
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
              <label
                htmlFor="payment-date"
                className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
              >
                Payment Date
              </label>
              <input
                id="payment-date"
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm text-[#2D2D34] outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="client-name"
                className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
              >
                Client / Company Name
              </label>
              <input
                id="client-name"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g., Apex Builders Pvt Ltd"
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm text-[#2D2D34] outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
              />
            </div>

            <div>
              <label
                htmlFor="payment-amount"
                className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
              >
                Payment Amount (₹)
              </label>
              <input
                id="payment-amount"
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm text-[#2D2D34] outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="payment-type"
                className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
              >
                Payment Type
              </label>
              <select
                id="payment-type"
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as PaymentType)}
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm text-[#2D2D34] outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
              >
                {PAYMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="payment-description"
                className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
              >
                Payment Description
              </label>
              <input
                id="payment-description"
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Monthly staffing retainer"
                className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm text-[#2D2D34] outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="payment-notes"
              className="mb-1.5 block text-sm font-medium text-[#2D2D34]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="payment-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="UTR / Cheque / Receipt reference or remarks"
              className="w-full rounded-xl border border-[#E5D4DC] bg-white px-3.5 py-2.5 text-sm text-[#2D2D34] outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#FCE4EC]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#FCE4EC] pt-4">
            <Link
              href="/dashboard/payments"
              className="rounded-xl border border-[#FCE4EC] bg-white px-4 py-2.5 text-sm font-medium text-[#5F6368] hover:bg-[#FFF5F8]"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E91E63] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#D81B60] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving Payment..." : "Save Payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
