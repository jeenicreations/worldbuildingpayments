"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Save,
  Shield,
} from "lucide-react";
import { formatDateTimeDisplay } from "@/lib/format";
import type { GoogleSheetsStatus } from "@/lib/types";

interface SyncLogRow {
  id: string;
  syncType: string;
  status: string;
  recordsSynced: number;
  message: string;
  createdAt: string;
}

export function SheetsSettingsPanel({
  initialStatus,
  initialLogs,
}: {
  initialStatus: GoogleSheetsStatus;
  initialLogs: SyncLogRow[];
}) {
  const [status, setStatus] = useState<GoogleSheetsStatus>(initialStatus);
  const [logs, setLogs] = useState<SyncLogRow[]>(initialLogs);
  const [spreadsheetId, setSpreadsheetId] = useState(initialStatus.spreadsheetId);
  const [serviceAccountEmail, setServiceAccountEmail] = useState(
    initialStatus.serviceAccountEmail
  );
  const [privateKey, setPrivateKey] = useState("");
  const [autoSync, setAutoSync] = useState(initialStatus.autoSync);

  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch("/api/sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_config",
          spreadsheetId,
          serviceAccountEmail,
          ...(privateKey.trim() ? { privateKey } : {}),
          autoSync,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Failed to save settings." });
        return;
      }
      setStatus(data.status);
      setPrivateKey("");
      setFeedback({ type: "ok", text: data.message });
    } catch {
      setFeedback({ type: "error", text: "Network error saving configuration." });
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncNow() {
    setFeedback(null);
    setSyncing(true);
    try {
      const res = await fetch("/api/sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_now" }),
      });
      const data = await res.json();
      if (data.status) setStatus(data.status);
      if (data.logs) setLogs(data.logs);
      setFeedback({
        type: res.ok && data.ok ? "ok" : "error",
        text: data.message || "Sync attempt finished.",
      });
    } catch {
      setFeedback({ type: "error", text: "Network error during sync." });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FCE4EC] text-[#E91E63]">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#2D2D34]">
              Google Sheets Integration & Backups
            </h1>
            <p className="text-sm text-[#5F6368]">
              Website database stays the primary source of truth; Google Sheets syncs automatically without duplicates.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSyncNow}
          disabled={syncing}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#D81B60] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync Now"}
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Status Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Connection Status
          </div>
          <div className="mt-2 flex items-center gap-2">
            {status.configured && status.lastSyncStatus !== "error" ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span className="text-base font-bold text-emerald-700">
                  Connected
                </span>
              </>
            ) : status.lastSyncStatus === "error" ? (
              <>
                <AlertCircle className="h-5 w-5 text-rose-600" />
                <span className="text-base font-bold text-rose-700">
                  Sync Error
                </span>
              </>
            ) : (
              <>
                <AlertCircle className="h-5 w-5 text-amber-600" />
                <span className="text-base font-bold text-amber-700">
                  Not Configured
                </span>
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Last Successful Sync
          </div>
          <div className="mt-2 text-sm font-bold text-[#2D2D34]">
            {formatDateTimeDisplay(status.lastSyncAt)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Pending Records
          </div>
          <div className="mt-2 text-xl font-bold text-[#E91E63]">
            {status.pendingPayments + status.pendingAdjustments}
          </div>
          <div className="text-xs text-[#5F6368]">
            {status.pendingPayments} payments • {status.pendingAdjustments} adjustments
          </div>
        </div>

        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-4">
          <div className="text-xs font-semibold uppercase text-[#5F6368]">
            Failed Sync Retries
          </div>
          <div className="mt-2 text-xl font-bold text-rose-600">
            {status.failedPayments + status.failedAdjustments}
          </div>
          <div className="text-xs text-[#5F6368]">
            Retried safely on Sync Now
          </div>
        </div>
      </div>

      {/* Sheet Tabs Structure + Config Form */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-[#2D2D34]">
            Service Account Credentials (Server-Side Only)
          </h2>
          <p className="mt-1 text-xs text-[#5F6368]">
            Private keys are encrypted on the server and never sent back to browser code. Share your Google Sheet with the service account email as Editor.
          </p>

          <form onSubmit={handleSaveConfig} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                Google Spreadsheet ID
              </label>
              <input
                type="text"
                required
                value={spreadsheetId}
                onChange={(e) => setSpreadsheetId(e.target.value)}
                placeholder="e.g., 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                className="w-full rounded-xl border border-[#E5D4DC] px-3.5 py-2 text-sm outline-none focus:border-[#E91E63]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                Service Account Email
              </label>
              <input
                type="email"
                required
                value={serviceAccountEmail}
                onChange={(e) => setServiceAccountEmail(e.target.value)}
                placeholder="sheets-sync@your-project.iam.gserviceaccount.com"
                className="w-full rounded-xl border border-[#E5D4DC] px-3.5 py-2 text-sm outline-none focus:border-[#E91E63]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                Service Account Private Key{" "}
                {status.hasPrivateKey && (
                  <span className="font-normal text-emerald-700">
                    (Stored securely — leave blank to keep existing)
                  </span>
                )}
              </label>
              <textarea
                rows={4}
                value={privateKey}
                onChange={(e) => setPrivateKey(e.target.value)}
                placeholder="-----BEGIN PRIVATE KEY-----&#10;...&#10;-----END PRIVATE KEY-----"
                className="w-full rounded-xl border border-[#E5D4DC] px-3.5 py-2 font-mono text-xs outline-none focus:border-[#E91E63]"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm text-[#2D2D34]">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
                className="h-4 w-4 accent-[#E91E63]"
              />
              Automatically sync new payments and approved adjustments in real time
            </label>

            <div className="flex items-center justify-between border-t border-[#FCE4EC] pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#5F6368]">
                <Shield className="h-3.5 w-3.5 text-[#E91E63]" />
                Encrypted with AES-256-GCM
              </span>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D81B60] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Configuration"}
              </button>
            </div>
          </form>
        </div>

        {/* Synchronized Tabs + Database Backups */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5">
            <h2 className="text-base font-bold text-[#2D2D34]">
              Synchronized Sheet Tabs
            </h2>
            <p className="mt-1 text-xs text-[#5F6368]">
              Deduplicated automatically by unique ID keys.
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                { tab: "Employees", desc: "Employee ID, name, email, joining date, status" },
                { tab: "Payments", desc: "Transaction ID, date, client, amount, type" },
                { tab: "Adjustments", desc: "Approved Plus & Minus adjustments + approver" },
                { tab: "Monthly Reports", desc: "Monthly per-employee totals & net collections" },
              ].map((item) => (
                <li
                  key={item.tab}
                  className="rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-3 py-2.5"
                >
                  <div className="font-semibold text-[#E91E63]">{item.tab}</div>
                  <div className="text-xs text-[#5F6368]">{item.desc}</div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#E91E63]" />
              <h2 className="text-base font-bold text-[#2D2D34]">
                Database Backups
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#5F6368]">
              Download an instant snapshot of all employees, payments, and adjustments.
            </p>
            <div className="mt-4 space-y-2">
              <a
                href="/api/backup?format=sqlite"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D81B60]"
              >
                <Download className="h-4 w-4" />
                Download SQLite Backup (.db)
              </a>
              <a
                href="/api/backup?format=json"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#FCE4EC] bg-[#FFF5F8] px-4 py-2 text-xs font-semibold text-[#E91E63] hover:bg-[#FCE4EC]"
              >
                <Download className="h-4 w-4" />
                Download JSON Snapshot (.json)
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Sync Logs */}
      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6">
        <h2 className="mb-3 text-base font-bold text-[#2D2D34]">
          Recent Sync Activity
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase text-[#5F6368]">
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Sync Type</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Records</th>
                <th className="px-3 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[#5F6368]">
                    No sync events recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-[#5F6368]">
                      {formatDateTimeDisplay(log.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-semibold uppercase">
                      {log.syncType}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          log.status === "connected"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium">
                      {log.recordsSynced}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[#5F6368]">
                      {log.message}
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
