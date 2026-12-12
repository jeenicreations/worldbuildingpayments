import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { generateUniqueCode } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { syncSinglePaymentToSheets } from "@/lib/google-sheets";
import { getLedgerRows, getPayments } from "@/lib/queries";
import type { PaymentType } from "@/lib/types";

const ALLOWED_PAYMENT_TYPES: PaymentType[] = [
  "Client Payment Received",
  "Cash",
  "UPI",
  "Bank Transfer",
  "Other",
];

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const view = sp.get("view") ?? "payments";
  const requestedEmployeeId = sp.get("employeeId") || undefined;

  // Employees can strictly see only their own records
  const scopedEmployeeId =
    user.role === "admin" ? requestedEmployeeId : user.employeeId || "__none__";

  const searchEmployee = user.role === "admin" ? sp.get("searchEmployee") ?? "" : "";
  const searchClient = sp.get("searchClient") ?? "";
  const date = sp.get("date") ?? "";
  const month = sp.get("month") ?? "";
  const sortBy = (sp.get("sortBy") ?? "date_desc") as
    | "date_desc"
    | "date_asc"
    | "amount_desc"
    | "amount_asc";

  if (view === "ledger") {
    const rows = getLedgerRows({
      employeeId: scopedEmployeeId,
      searchEmployee,
      searchClient,
      date,
      month,
      sortBy,
    });
    return NextResponse.json({ rows });
  }

  const payments = getPayments({
    employeeId: scopedEmployeeId,
    searchEmployee,
    searchClient,
    date,
    month,
  });
  return NextResponse.json({ payments });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const targetEmployeeId =
      user.role === "admin" && body?.employeeId
        ? String(body.employeeId)
        : user.employeeId;

    if (!targetEmployeeId) {
      return NextResponse.json(
        { error: "No employee profile is linked to this account." },
        { status: 400 }
      );
    }

    const clientName = String(body?.clientName ?? "").trim();
    const paymentDate = String(body?.paymentDate ?? "").trim();
    const description = String(body?.description ?? "").trim();
    const amount = Number(body?.amount);
    const paymentType = String(body?.paymentType ?? "") as PaymentType;
    const notes = String(body?.notes ?? "").trim();
    const idempotencyKey = body?.idempotencyKey
      ? String(body.idempotencyKey).trim()
      : null;

    if (!clientName || !paymentDate || !description) {
      return NextResponse.json(
        { error: "Client Name, Payment Date, and Description are required." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Payment Amount must be greater than ₹0." },
        { status: 400 }
      );
    }
    if (!ALLOWED_PAYMENT_TYPES.includes(paymentType)) {
      return NextResponse.json(
        { error: "Please select a valid Payment Type." },
        { status: 400 }
      );
    }

    const db = getDb();
    const empRow = db
      .prepare("SELECT id, status FROM employees WHERE id = ?")
      .get(targetEmployeeId) as { id: string; status: string } | undefined;

    if (!empRow) {
      return NextResponse.json({ error: "Employee not found." }, { status: 404 });
    }
    if (empRow.status !== "active") {
      return NextResponse.json(
        { error: "Cannot record payments for an inactive employee." },
        { status: 400 }
      );
    }

    if (idempotencyKey) {
      const existing = db
        .prepare("SELECT id, transaction_id AS transactionId FROM payments WHERE idempotency_key = ?")
        .get(idempotencyKey) as { id: string; transactionId: string } | undefined;
      if (existing) {
        return NextResponse.json({ payment: existing, duplicatePrevented: true });
      }
    }

    const id = crypto.randomUUID();
    const transactionId = generateUniqueCode("TXN");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO payments (
         id, transaction_id, idempotency_key, employee_id, recorded_by_user_id,
         client_name, payment_date, description, amount, payment_type, notes,
         sheets_sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(
      id,
      transactionId,
      idempotencyKey,
      targetEmployeeId,
      user.userId,
      clientName,
      paymentDate,
      description,
      Math.round(amount * 100) / 100,
      paymentType,
      notes,
      now
    );

    // Non-blocking Google Sheets auto-sync
    await syncSinglePaymentToSheets(id);

    const saved = db
      .prepare(
        `SELECT p.id, p.transaction_id AS transactionId, p.sheets_sync_status AS sheetsSyncStatus
         FROM payments p WHERE p.id = ?`
      )
      .get(id);

    return NextResponse.json({ payment: saved }, { status: 201 });
  } catch (err) {
    console.error("Create payment error:", err);
    return NextResponse.json(
      { error: "Unable to save payment entry." },
      { status: 500 }
    );
  }
}
