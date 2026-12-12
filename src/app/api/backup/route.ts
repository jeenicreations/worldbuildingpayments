import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb, getDbFilePath } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "Forbidden: Admin access required." },
      { status: 403 }
    );
  }

  const format = req.nextUrl.searchParams.get("format") ?? "json";

  if (format === "sqlite") {
    const dbPath = getDbFilePath();
    if (!fs.existsSync(dbPath)) {
      return NextResponse.json({ error: "Database file not found." }, { status: 404 });
    }
    const bytes = fs.readFileSync(dbPath);
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="wbs-backup-${stamp}.db"`,
      },
    });
  }

  const db = getDb();
  const employees = db
    .prepare(
      `SELECT id, user_id, employee_code, name, email, joining_date, status, created_at, updated_at
       FROM employees ORDER BY employee_code ASC`
    )
    .all();
  const payments = db
    .prepare("SELECT * FROM payments ORDER BY payment_date DESC, created_at DESC")
    .all();
  const adjustments = db
    .prepare("SELECT * FROM adjustments ORDER BY adjustment_date DESC, created_at DESC")
    .all();

  const payload = {
    exportedAt: new Date().toISOString(),
    company: "WORLD BUILDING STAFF",
    exportedBy: user.email,
    counts: {
      employees: employees.length,
      payments: payments.length,
      adjustments: adjustments.length,
    },
    employees,
    payments,
    adjustments,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="wbs-backup-${stamp}.json"`,
    },
  });
}
