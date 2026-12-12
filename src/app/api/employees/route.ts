import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { getEmployees } from "@/lib/queries";
import { todayISO } from "@/lib/format";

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

  const search = req.nextUrl.searchParams.get("search") ?? "";
  const includeAdmins = req.nextUrl.searchParams.get("includeAdmins") === "1";
  const employees = getEmployees(search, includeAdmins);
  return NextResponse.json({ employees });
}

export async function POST(req: NextRequest) {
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

  try {
    const body = await req.json();
    const name = String(body?.name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const employeeCode = String(body?.employeeCode ?? "").trim().toUpperCase();
    const password = String(body?.password ?? "");
    const joiningDate = String(body?.joiningDate ?? todayISO()).trim();
    const status = body?.status === "inactive" ? "inactive" : "active";

    if (!name || !email || !employeeCode || !password) {
      return NextResponse.json(
        { error: "Employee ID, Name, Email, and Password are required." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existingEmail = db
      .prepare("SELECT id FROM users WHERE LOWER(email) = ?")
      .get(email);
    if (existingEmail) {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 }
      );
    }

    const existingCode = db
      .prepare("SELECT id FROM employees WHERE UPPER(employee_code) = ?")
      .get(employeeCode);
    if (existingCode) {
      return NextResponse.json(
        { error: "This Employee ID already exists." },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const employeeId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, role, name, is_active, created_at, updated_at)
         VALUES (?, ?, ?, 'employee', ?, ?, ?, ?)`
      ).run(userId, email, passwordHash, name, status === "active" ? 1 : 0, now, now);

      db.prepare(
        `INSERT INTO employees (id, user_id, employee_code, name, email, joining_date, status, sheets_sync_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      ).run(employeeId, userId, employeeCode, name, email, joiningDate, status, now, now);

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return NextResponse.json(
      {
        employee: {
          id: employeeId,
          userId,
          employeeCode,
          name,
          email,
          joiningDate,
          status,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create employee error:", err);
    return NextResponse.json(
      { error: "Unable to create employee account." },
      { status: 500 }
    );
  }
}
