import crypto from "node:crypto";
import { google } from "googleapis";
import { getDb } from "./db";
import { decryptSecret, encryptSecret } from "./crypto";
import type { GoogleSheetsStatus } from "./types";

const REQUIRED_TABS = ["Employees", "Payments", "Adjustments", "Monthly Reports"] as const;

interface SheetsCredentials {
  spreadsheetId: string;
  serviceAccountEmail: string;
  privateKey: string;
  autoSync: boolean;
  source: "env" | "database";
}

function resolveCredentials(): SheetsCredentials | null {
  const envSpreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  const envEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const envKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();

  if (envSpreadsheetId && envEmail && envKey) {
    const db = getDb();
    const row = db
      .prepare("SELECT auto_sync FROM google_sheets_config WHERE id = 1")
      .get() as { auto_sync: number } | undefined;
    return {
      spreadsheetId: envSpreadsheetId,
      serviceAccountEmail: envEmail,
      privateKey: envKey,
      autoSync: row ? row.auto_sync === 1 : true,
      source: "env",
    };
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT spreadsheet_id, service_account_email, private_key_encrypted, auto_sync
       FROM google_sheets_config WHERE id = 1`
    )
    .get() as
    | {
        spreadsheet_id: string;
        service_account_email: string;
        private_key_encrypted: string;
        auto_sync: number;
      }
    | undefined;

  if (!row || !row.spreadsheet_id || !row.service_account_email || !row.private_key_encrypted) {
    return null;
  }

  try {
    const privateKey = decryptSecret(row.private_key_encrypted).replace(/\\n/g, "\n").trim();
    return {
      spreadsheetId: row.spreadsheet_id.trim(),
      serviceAccountEmail: row.service_account_email.trim(),
      privateKey,
      autoSync: row.auto_sync === 1,
      source: "database",
    };
  } catch {
    return null;
  }
}

export function getGoogleSheetsStatus(): GoogleSheetsStatus {
  const db = getDb();
  const creds = resolveCredentials();
  const row = db
    .prepare(
      `SELECT spreadsheet_id, service_account_email, private_key_encrypted,
              auto_sync, last_sync_at, last_sync_status, last_sync_message
       FROM google_sheets_config WHERE id = 1`
    )
    .get() as
    | {
        spreadsheet_id: string;
        service_account_email: string;
        private_key_encrypted: string;
        auto_sync: number;
        last_sync_at: string | null;
        last_sync_status: string;
        last_sync_message: string | null;
      }
    | undefined;

  const payCounts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN sheets_sync_status = 'pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN sheets_sync_status = 'failed' THEN 1 ELSE 0 END) AS failed
       FROM payments`
    )
    .get() as { pending: number | null; failed: number | null };

  const adjCounts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'approved' AND sheets_sync_status = 'pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'approved' AND sheets_sync_status = 'failed' THEN 1 ELSE 0 END) AS failed
       FROM adjustments`
    )
    .get() as { pending: number | null; failed: number | null };

  const configured = Boolean(creds);
  let lastSyncStatus: GoogleSheetsStatus["lastSyncStatus"] = "not_configured";
  if (configured) {
    lastSyncStatus =
      row?.last_sync_status === "error"
        ? "error"
        : row?.last_sync_status === "connected"
          ? "connected"
          : "connected";
  } else if (row?.last_sync_status === "error") {
    lastSyncStatus = "error";
  }

  return {
    configured,
    source: creds ? creds.source : "none",
    spreadsheetId: creds?.spreadsheetId || row?.spreadsheet_id || "",
    serviceAccountEmail: creds?.serviceAccountEmail || row?.service_account_email || "",
    hasPrivateKey: Boolean(creds?.privateKey || row?.private_key_encrypted),
    autoSync: row ? row.auto_sync === 1 : true,
    lastSyncAt: row?.last_sync_at ?? null,
    lastSyncStatus,
    lastSyncMessage:
      row?.last_sync_message ??
      (configured
        ? "Credentials configured. Ready to sync."
        : "Add Spreadsheet ID and Google Service Account credentials to enable live sync."),
    pendingPayments: payCounts.pending ?? 0,
    failedPayments: payCounts.failed ?? 0,
    pendingAdjustments: adjCounts.pending ?? 0,
    failedAdjustments: adjCounts.failed ?? 0,
  };
}

export function saveGoogleSheetsConfig(input: {
  spreadsheetId: string;
  serviceAccountEmail: string;
  privateKey?: string;
  autoSync: boolean;
}) {
  const db = getDb();
  const existing = db
    .prepare("SELECT private_key_encrypted FROM google_sheets_config WHERE id = 1")
    .get() as { private_key_encrypted: string } | undefined;

  const encryptedKey =
    input.privateKey && input.privateKey.trim().length > 0
      ? encryptSecret(input.privateKey.trim())
      : existing?.private_key_encrypted ?? "";

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE google_sheets_config
     SET spreadsheet_id = ?, service_account_email = ?, private_key_encrypted = ?,
         auto_sync = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    input.spreadsheetId.trim(),
    input.serviceAccountEmail.trim(),
    encryptedKey,
    input.autoSync ? 1 : 0,
    now
  );
}

async function createSheetsClient(creds: SheetsCredentials) {
  const auth = new google.auth.JWT({
    email: creds.serviceAccountEmail,
    key: creds.privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

async function ensureTabsAndHeaders(
  sheets: Awaited<ReturnType<typeof createSheetsClient>>,
  spreadsheetId: string
) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const existingTitles = new Set(
    (meta.data.sheets ?? []).map((s) => s.properties?.title).filter(Boolean) as string[]
  );

  const requests = REQUIRED_TABS.filter((t) => !existingTitles.has(t)).map((title) => ({
    addSheet: { properties: { title } },
  }));

  if (requests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    });
  }

  const headers: Record<(typeof REQUIRED_TABS)[number], string[]> = {
    Employees: ["Employee ID", "Name", "Email", "Joining Date", "Status", "Updated At"],
    Payments: [
      "Transaction ID",
      "Payment Date",
      "Employee ID",
      "Employee Name",
      "Client Name",
      "Description",
      "Amount (INR)",
      "Payment Type",
      "Notes",
      "Created At",
    ],
    Adjustments: [
      "Adjustment ID",
      "Date",
      "Employee ID",
      "Employee Name",
      "Type",
      "Amount (INR)",
      "Reason",
      "Status",
      "Created By",
      "Approved By",
      "Approved At",
    ],
    "Monthly Reports": [
      "Month-Employee Key",
      "Month",
      "Employee ID",
      "Employee Name",
      "Client Payments (INR)",
      "Plus Adjustments (INR)",
      "Minus Adjustments (INR)",
      "Net Total (INR)",
      "Transactions",
    ],
  };

  for (const tab of REQUIRED_TABS) {
    const firstRow = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${tab}'!A1:K1`,
    });
    if (!firstRow.data.values || firstRow.data.values.length === 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${tab}'!A1`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [headers[tab]] },
      });
    }
  }
}

async function upsertRowsByKey(
  sheets: Awaited<ReturnType<typeof createSheetsClient>>,
  spreadsheetId: string,
  tabName: string,
  rows: Array<Array<string | number>>
) {
  if (rows.length === 0) return;

  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${tabName}'!A:A`,
  });
  const keyIndex = new Map<string, number>();
  (existing.data.values ?? []).forEach((r, idx) => {
    if (idx > 0 && r[0]) {
      keyIndex.set(String(r[0]), idx + 1);
    }
  });

  const toAppend: Array<Array<string | number>> = [];
  const toUpdate: Array<{ range: string; values: Array<Array<string | number>> }> = [];

  for (const row of rows) {
    const key = String(row[0]);
    const rowNumber = keyIndex.get(key);
    if (rowNumber) {
      toUpdate.push({
        range: `'${tabName}'!A${rowNumber}`,
        values: [row],
      });
    } else {
      keyIndex.set(key, -1); // prevent duplicate within same batch
      toAppend.push(row);
    }
  }

  if (toUpdate.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: toUpdate,
      },
    });
  }

  if (toAppend.length > 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `'${tabName}'!A1`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: toAppend },
    });
  }
}

function logSync(syncType: string, status: string, recordsSynced: number, message: string) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO sync_logs (id, sync_type, status, records_synced, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), syncType, status, recordsSynced, message, now);
}

export async function syncSinglePaymentToSheets(paymentId: string): Promise<void> {
  const creds = resolveCredentials();
  const db = getDb();
  if (!creds || !creds.autoSync) return;

  const payment = db
    .prepare(
      `SELECT p.*, e.employee_code, e.name AS employee_name
       FROM payments p
       JOIN employees e ON e.id = p.employee_id
       WHERE p.id = ?`
    )
    .get(paymentId) as
    | {
        id: string;
        transaction_id: string;
        payment_date: string;
        employee_code: string;
        employee_name: string;
        client_name: string;
        description: string;
        amount: number;
        payment_type: string;
        notes: string;
        created_at: string;
      }
    | undefined;

  if (!payment) return;

  try {
    const sheets = await createSheetsClient(creds);
    await ensureTabsAndHeaders(sheets, creds.spreadsheetId);
    await upsertRowsByKey(sheets, creds.spreadsheetId, "Payments", [
      [
        payment.transaction_id,
        payment.payment_date,
        payment.employee_code,
        payment.employee_name,
        payment.client_name,
        payment.description,
        payment.amount,
        payment.payment_type,
        payment.notes,
        payment.created_at,
      ],
    ]);

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE payments SET sheets_sync_status = 'synced', sheets_sync_error = NULL, sheets_synced_at = ?
       WHERE id = ?`
    ).run(now, paymentId);
    db.prepare(
      `UPDATE google_sheets_config
       SET last_sync_at = ?, last_sync_status = 'connected', last_sync_message = ?, updated_at = ?
       WHERE id = 1`
    ).run(now, `Auto-synced payment ${payment.transaction_id}`, now);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Google Sheets sync failed";
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE payments SET sheets_sync_status = 'failed', sheets_sync_error = ? WHERE id = ?`
    ).run(msg, paymentId);
    db.prepare(
      `UPDATE google_sheets_config
       SET last_sync_status = 'error', last_sync_message = ?, updated_at = ?
       WHERE id = 1`
    ).run(msg, now);
    logSync("auto_payment", "failed", 0, msg);
  }
}

export async function syncSingleAdjustmentToSheets(adjustmentId: string): Promise<void> {
  const creds = resolveCredentials();
  const db = getDb();
  if (!creds || !creds.autoSync) return;

  const adj = db
    .prepare(
      `SELECT a.*, e.employee_code, e.name AS employee_name
       FROM adjustments a
       JOIN employees e ON e.id = a.employee_id
       WHERE a.id = ?`
    )
    .get(adjustmentId) as
    | {
        id: string;
        adjustment_id: string;
        adjustment_date: string;
        employee_code: string;
        employee_name: string;
        type: "plus" | "minus";
        amount: number;
        reason: string;
        status: string;
        created_by_name: string;
        approved_by_name: string | null;
        approved_at: string | null;
      }
    | undefined;

  if (!adj || adj.status !== "approved") return;

  try {
    const sheets = await createSheetsClient(creds);
    await ensureTabsAndHeaders(sheets, creds.spreadsheetId);
    await upsertRowsByKey(sheets, creds.spreadsheetId, "Adjustments", [
      [
        adj.adjustment_id,
        adj.adjustment_date,
        adj.employee_code,
        adj.employee_name,
        adj.type.toUpperCase(),
        adj.amount,
        adj.reason,
        adj.status.toUpperCase(),
        adj.created_by_name,
        adj.approved_by_name ?? "",
        adj.approved_at ?? "",
      ],
    ]);

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE adjustments SET sheets_sync_status = 'synced', sheets_sync_error = NULL, sheets_synced_at = ?
       WHERE id = ?`
    ).run(now, adjustmentId);
    db.prepare(
      `UPDATE google_sheets_config
       SET last_sync_at = ?, last_sync_status = 'connected', last_sync_message = ?, updated_at = ?
       WHERE id = 1`
    ).run(now, `Auto-synced adjustment ${adj.adjustment_id}`, now);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Google Sheets sync failed";
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE adjustments SET sheets_sync_status = 'failed', sheets_sync_error = ? WHERE id = ?`
    ).run(msg, adjustmentId);
    db.prepare(
      `UPDATE google_sheets_config
       SET last_sync_status = 'error', last_sync_message = ?, updated_at = ?
       WHERE id = 1`
    ).run(msg, now);
    logSync("auto_adjustment", "failed", 0, msg);
  }
}

export async function syncAllToGoogleSheets(): Promise<{
  ok: boolean;
  recordsSynced: number;
  message: string;
}> {
  const creds = resolveCredentials();
  const db = getDb();

  if (!creds) {
    return {
      ok: false,
      recordsSynced: 0,
      message: "Google Sheets credentials are not configured.",
    };
  }

  try {
    const sheets = await createSheetsClient(creds);
    await ensureTabsAndHeaders(sheets, creds.spreadsheetId);

    // 1. Employees tab
    const employees = db
      .prepare(
        `SELECT e.employee_code, e.name, e.email, e.joining_date, e.status, e.updated_at
         FROM employees e
         ORDER BY e.employee_code ASC`
      )
      .all() as Array<{
      employee_code: string;
      name: string;
      email: string;
      joining_date: string;
      status: string;
      updated_at: string;
    }>;

    await upsertRowsByKey(
      sheets,
      creds.spreadsheetId,
      "Employees",
      employees.map((e) => [
        e.employee_code,
        e.name,
        e.email,
        e.joining_date,
        e.status.toUpperCase(),
        e.updated_at,
      ])
    );

    // 2. Payments tab
    const payments = db
      .prepare(
        `SELECT p.id, p.transaction_id, p.payment_date, e.employee_code, e.name AS employee_name,
                p.client_name, p.description, p.amount, p.payment_type, p.notes, p.created_at
         FROM payments p
         JOIN employees e ON e.id = p.employee_id
         ORDER BY p.payment_date ASC`
      )
      .all() as Array<{
      id: string;
      transaction_id: string;
      payment_date: string;
      employee_code: string;
      employee_name: string;
      client_name: string;
      description: string;
      amount: number;
      payment_type: string;
      notes: string;
      created_at: string;
    }>;

    await upsertRowsByKey(
      sheets,
      creds.spreadsheetId,
      "Payments",
      payments.map((p) => [
        p.transaction_id,
        p.payment_date,
        p.employee_code,
        p.employee_name,
        p.client_name,
        p.description,
        p.amount,
        p.payment_type,
        p.notes,
        p.created_at,
      ])
    );

    // 3. Adjustments tab (approved adjustments)
    const adjustments = db
      .prepare(
        `SELECT a.id, a.adjustment_id, a.adjustment_date, e.employee_code, e.name AS employee_name,
                a.type, a.amount, a.reason, a.status, a.created_by_name, a.approved_by_name, a.approved_at
         FROM adjustments a
         JOIN employees e ON e.id = a.employee_id
         WHERE a.status = 'approved'
         ORDER BY a.adjustment_date ASC`
      )
      .all() as Array<{
      id: string;
      adjustment_id: string;
      adjustment_date: string;
      employee_code: string;
      employee_name: string;
      type: string;
      amount: number;
      reason: string;
      status: string;
      created_by_name: string;
      approved_by_name: string | null;
      approved_at: string | null;
    }>;

    await upsertRowsByKey(
      sheets,
      creds.spreadsheetId,
      "Adjustments",
      adjustments.map((a) => [
        a.adjustment_id,
        a.adjustment_date,
        a.employee_code,
        a.employee_name,
        a.type.toUpperCase(),
        a.amount,
        a.reason,
        a.status.toUpperCase(),
        a.created_by_name,
        a.approved_by_name ?? "",
        a.approved_at ?? "",
      ])
    );

    // 4. Monthly Reports tab
    const monthlyMap = new Map<
      string,
      {
        key: string;
        month: string;
        code: string;
        name: string;
        payments: number;
        plus: number;
        minus: number;
        txCount: number;
      }
    >();

    for (const p of payments) {
      const month = p.payment_date.slice(0, 7);
      const key = `${month}-${p.employee_code}`;
      const row = monthlyMap.get(key) ?? {
        key,
        month,
        code: p.employee_code,
        name: p.employee_name,
        payments: 0,
        plus: 0,
        minus: 0,
        txCount: 0,
      };
      row.payments += p.amount;
      row.txCount += 1;
      monthlyMap.set(key, row);
    }

    for (const a of adjustments) {
      const month = a.adjustment_date.slice(0, 7);
      const key = `${month}-${a.employee_code}`;
      const row = monthlyMap.get(key) ?? {
        key,
        month,
        code: a.employee_code,
        name: a.employee_name,
        payments: 0,
        plus: 0,
        minus: 0,
        txCount: 0,
      };
      if (a.type === "plus") row.plus += a.amount;
      else row.minus += a.amount;
      row.txCount += 1;
      monthlyMap.set(key, row);
    }

    const monthlyRows = Array.from(monthlyMap.values()).map((m) => [
      m.key,
      m.month,
      m.code,
      m.name,
      m.payments,
      m.plus,
      m.minus,
      m.payments + m.plus - m.minus,
      m.txCount,
    ]);

    await upsertRowsByKey(sheets, creds.spreadsheetId, "Monthly Reports", monthlyRows);

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE employees SET sheets_sync_status = 'synced'`
    ).run();
    db.prepare(
      `UPDATE payments SET sheets_sync_status = 'synced', sheets_sync_error = NULL, sheets_synced_at = ?`
    ).run(now);
    db.prepare(
      `UPDATE adjustments SET sheets_sync_status = 'synced', sheets_sync_error = NULL, sheets_synced_at = ?
       WHERE status = 'approved'`
    ).run(now);

    const totalRecords =
      employees.length + payments.length + adjustments.length + monthlyRows.length;
    const msg = `Synced ${employees.length} employees, ${payments.length} payments, ${adjustments.length} adjustments, and ${monthlyRows.length} monthly summary rows.`;

    db.prepare(
      `UPDATE google_sheets_config
       SET last_sync_at = ?, last_sync_status = 'connected', last_sync_message = ?, updated_at = ?
       WHERE id = 1`
    ).run(now, msg, now);

    logSync("manual_full", "connected", totalRecords, msg);
    return { ok: true, recordsSynced: totalRecords, message: msg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to synchronize with Google Sheets.";
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE google_sheets_config
       SET last_sync_status = 'error', last_sync_message = ?, updated_at = ?
       WHERE id = 1`
    ).run(msg, now);
    logSync("manual_full", "failed", 0, msg);
    return { ok: false, recordsSynced: 0, message: msg };
  }
}

export function getSyncLogs(limit = 15) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, sync_type AS syncType, status, records_synced AS recordsSynced, message, created_at AS createdAt
       FROM sync_logs
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: string;
    syncType: string;
    status: string;
    recordsSynced: number;
    message: string;
    createdAt: string;
  }>;
  return rows.map((r) => ({ ...r }));
}
