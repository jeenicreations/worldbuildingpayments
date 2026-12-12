import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, revokeAllUserSessions } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { getEmployeeSummaryById } from "@/lib/queries";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (user.role !== "admin" && user.employeeId !== id) {
    return NextResponse.json(
      { error: "Forbidden: You can only view your own records." },
      { status: 403 }
    );
  }

  const summary = getEmployeeSummaryById(id);
  if (!summary) {
    return NextResponse.json({ error: "Employee not found." }, { status: 404 });
  }

  return NextResponse.json(summary);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const db = getDb();
    const existing = db
      .prepare(
        `SELECT e.id, e.user_id, e.employee_code, e.name, e.email, e.joining_date, e.status, u.role
         FROM employees e
         JOIN users u ON u.id = e.user_id
         WHERE e.id = ?`
      )
      .get(id) as
      | {
          id: string;
          user_id: string;
          employee_code: string;
          name: string;
          email: string;
          joining_date: string;
          status: "active" | "inactive";
          role: string;
        }
      | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Employee not found." }, { status: 404 });
    }

    const body = await req.json();
    const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
    const email =
      body?.email !== undefined ? String(body.email).trim().toLowerCase() : existing.email;
    const employeeCode =
      body?.employeeCode !== undefined
        ? String(body.employeeCode).trim().toUpperCase()
        : existing.employee_code;
    const joiningDate =
      body?.joiningDate !== undefined
        ? String(body.joiningDate).trim()
        : existing.joining_date;
    const status =
      body?.status === "inactive" || body?.status === "active"
        ? body.status
        : existing.status;
    const newPassword = body?.password ? String(body.password) : "";

    if (!name || !email || !employeeCode) {
      return NextResponse.json(
        { error: "Employee ID, Name, and Email cannot be empty." },
        { status: 400 }
      );
    }

    if (newPassword && newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const dupEmail = db
      .prepare("SELECT id FROM users WHERE LOWER(email) = ? AND id != ?")
      .get(email, existing.user_id);
    if (dupEmail) {
      return NextResponse.json(
        { error: "Another user already uses this email address." },
        { status: 409 }
      );
    }

    const dupCode = db
      .prepare("SELECT id FROM employees WHERE UPPER(employee_code) = ? AND id != ?")
      .get(employeeCode, existing.id);
    if (dupCode) {
      return NextResponse.json(
        { error: "Another employee already uses this Employee ID." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    db.exec("BEGIN");
    try {
      if (newPassword) {
        db.prepare(
          `UPDATE users SET name = ?, email = ?, is_active = ?, password_hash = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          name,
          email,
          status === "active" ? 1 : 0,
          hashPassword(newPassword),
          now,
          existing.user_id
        );
      } else {
        db.prepare(
          `UPDATE users SET name = ?, email = ?, is_active = ?, updated_at = ?
           WHERE id = ?`
        ).run(name, email, status === "active" ? 1 : 0, now, existing.user_id);
      }

      db.prepare(
        `UPDATE employees
         SET employee_code = ?, name = ?, email = ?, joining_date = ?, status = ?,
             sheets_sync_status = 'pending', updated_at = ?
         WHERE id = ?`
      ).run(employeeCode, name, email, joiningDate, status, now, existing.id);

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    if (status === "inactive" || newPassword) {
      revokeAllUserSessions(existing.user_id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update employee error:", err);
    return NextResponse.json(
      { error: "Unable to update employee." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const db = getDb();
  const emp = db
    .prepare(
      `SELECT e.id, e.user_id, u.role
       FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE e.id = ?`
    )
    .get(id) as { id: string; user_id: string; role: string } | undefined;

  if (!emp) {
    return NextResponse.json({ error: "Employee not found." }, { status: 404 });
  }
  if (emp.role === "admin") {
    return NextResponse.json(
      { error: "Cannot delete the administrator account." },
      { status: 400 }
    );
  }

  const payCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM payments WHERE employee_id = ?").get(id) as {
      cnt: number;
    }
  ).cnt;
  const adjCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM adjustments WHERE employee_id = ?").get(id) as {
      cnt: number;
    }
  ).cnt;

  if (payCount > 0 || adjCount > 0) {
    return NextResponse.json(
      {
        error:
          "This employee has recorded payments or adjustments. Please deactivate the account instead to preserve financial audit records.",
      },
      { status: 409 }
    );
  }

  db.prepare("DELETE FROM users WHERE id = ?").run(emp.user_id);
  return NextResponse.json({ ok: true });
}
