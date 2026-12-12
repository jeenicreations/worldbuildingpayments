import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { generateUniqueCode } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { syncSingleAdjustmentToSheets } from "@/lib/google-sheets";
import { getAdjustments } from "@/lib/queries";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const requestedEmployeeId = sp.get("employeeId") || undefined;
  const status = sp.get("status") || undefined;

  const scopedEmployeeId =
    user.role === "admin" ? requestedEmployeeId : user.employeeId || "__none__";

  const adjustments = getAdjustments({
    employeeId: scopedEmployeeId,
    status,
  });

  return NextResponse.json({ adjustments });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const type = body?.type === "plus" || body?.type === "minus" ? body.type : null;
    const amount = Number(body?.amount);
    const reason = String(body?.reason ?? "").trim();
    const adjustmentDate = String(body?.adjustmentDate ?? "").trim();

    const targetEmployeeId =
      user.role === "admin" && body?.employeeId
        ? String(body.employeeId)
        : user.employeeId;

    if (!type) {
      return NextResponse.json(
        { error: "Adjustment type must be 'plus' or 'minus'." },
        { status: 400 }
      );
    }
    if (!targetEmployeeId) {
      return NextResponse.json(
        { error: "Employee selection is required." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Adjustment amount must be greater than ₹0." },
        { status: 400 }
      );
    }
    if (!reason || !adjustmentDate) {
      return NextResponse.json(
        { error: "Reason and adjustment date are required." },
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

    const id = crypto.randomUUID();
    const adjustmentId = generateUniqueCode("ADJ");
    const now = new Date().toISOString();
    const isAdmin = user.role === "admin";
    const status = isAdmin ? "approved" : "pending";

    db.prepare(
      `INSERT INTO adjustments (
         id, adjustment_id, employee_id, type, amount, reason, adjustment_date,
         status, created_by_user_id, created_by_name, approved_by_user_id, approved_by_name,
         approved_at, review_note, sheets_sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(
      id,
      adjustmentId,
      targetEmployeeId,
      type,
      Math.round(amount * 100) / 100,
      reason,
      adjustmentDate,
      status,
      user.userId,
      user.name,
      isAdmin ? user.userId : null,
      isAdmin ? user.name : null,
      isAdmin ? now : null,
      isAdmin ? "Recorded by administrator" : null,
      now
    );

    if (isAdmin) {
      await syncSingleAdjustmentToSheets(id);
    }

    return NextResponse.json(
      {
        adjustment: {
          id,
          adjustmentId,
          status,
        },
        message: isAdmin
          ? "Adjustment recorded and applied."
          : "Adjustment submitted for admin approval.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create adjustment error:", err);
    return NextResponse.json(
      { error: "Unable to record adjustment." },
      { status: 500 }
    );
  }
}
