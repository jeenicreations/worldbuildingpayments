import crypto from "node:crypto";
import type { SessionUser } from "./auth";
import { hashPassword, sha256 } from "./crypto";
import { getDb } from "./db";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalTimeHMS(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function parseValidBusinessLines(rawInput: string): {
  validCount: number;
  normalizedLines: string[];
} {
  const lines = rawInput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return {
    validCount: lines.length,
    normalizedLines: lines,
  };
}

export function getEmployeeDashboardState(actor: SessionUser) {
  if (actor.role !== "employee") {
    throw new ForbiddenError("Employee account required.");
  }

  const db = getDb();
  const today = getLocalTodayISO();
  const now = new Date();
  const currentMonthLabel = `${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;

  // Enforced database-level scoping: only reads count for actor.userId on today's date.
  // Never returns previous raw records or other employees' data.
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(valid_record_count), 0) AS todayCount
       FROM work_submissions
       WHERE employee_id = ? AND submission_date = ?`
    )
    .get(actor.userId, today) as { todayCount: number };

  return {
    nickname: actor.nickname ?? "",
    currentMonthLabel,
    todayDate: today,
    todayCount: row.todayCount ?? 0,
  };
}

export function submitDailyWork(
  actor: SessionUser,
  rawData: string,
  idempotencyKey: string
) {
  if (actor.role !== "employee" || !actor.isActive) {
    throw new ForbiddenError("Only active employees can submit daily work.");
  }
  if (!actor.nickname) {
    throw new ForbiddenError("Employee nickname is not assigned.");
  }

  const trimmedKey = idempotencyKey.trim();
  if (!trimmedKey) {
    return { ok: false as const, status: 400, error: "Submission token is missing." };
  }

  const { validCount, normalizedLines } = parseValidBusinessLines(rawData);
  if (validCount === 0) {
    return {
      ok: false as const,
      status: 400,
      error: "Please enter at least one valid business record before submitting.",
    };
  }

  const db = getDb();
  const submissionDate = getLocalTodayISO();
  const submissionTime = getLocalTimeHMS();
  const payloadHash = sha256(normalizedLines.join("\n"));

  // Prevent duplicate counting on refresh or retry via idempotency_key
  const existingByKey = db
    .prepare(
      `SELECT id, valid_record_count AS validCount, submission_date AS submissionDate, submission_time AS submissionTime
       FROM work_submissions
       WHERE idempotency_key = ?`
    )
    .get(trimmedKey) as
    | {
        id: string;
        validCount: number;
        submissionDate: string;
        submissionTime: string;
      }
    | undefined;

  if (existingByKey) {
    const todayRow = db
      .prepare(
        `SELECT COALESCE(SUM(valid_record_count), 0) AS todayCount
         FROM work_submissions
         WHERE employee_id = ? AND submission_date = ?`
      )
      .get(actor.userId, submissionDate) as { todayCount: number };

    return {
      ok: true as const,
      duplicatePrevented: true,
      addedCount: 0,
      todayCount: todayRow.todayCount ?? 0,
      submissionDate: existingByKey.submissionDate,
      submissionTime: existingByKey.submissionTime,
    };
  }

  // Also prevent identical batch re-submission on the same day
  const existingSamePayload = db
    .prepare(
      `SELECT id FROM work_submissions
       WHERE employee_id = ? AND submission_date = ? AND payload_hash = ?`
    )
    .get(actor.userId, submissionDate, payloadHash);

  if (existingSamePayload) {
    return {
      ok: false as const,
      status: 409,
      error: "Duplicate submission detected. These exact records were already counted today.",
    };
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO work_submissions (
       id, employee_id, employee_nickname, submission_date, submission_time,
       valid_record_count, idempotency_key, payload_hash, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    actor.userId,
    actor.nickname,
    submissionDate,
    submissionTime,
    validCount,
    trimmedKey,
    payloadHash,
    nowIso
  );

  const todayRow = db
    .prepare(
      `SELECT COALESCE(SUM(valid_record_count), 0) AS todayCount
       FROM work_submissions
       WHERE employee_id = ? AND submission_date = ?`
    )
    .get(actor.userId, submissionDate) as { todayCount: number };

  return {
    ok: true as const,
    duplicatePrevented: false,
    addedCount: validCount,
    todayCount: todayRow.todayCount ?? 0,
    submissionDate,
    submissionTime,
  };
}

function assertAdmin(actor: SessionUser) {
  if (actor.role !== "admin") {
    throw new ForbiddenError("Admin access required.");
  }
}

export function getAdminEmployeesOverview(
  actor: SessionUser,
  year: number,
  month: number
) {
  assertAdmin(actor);

  const db = getDb();
  const today = getLocalTodayISO();
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

  const rows = db
    .prepare(
      `SELECT
         u.id,
         u.username,
         u.nickname,
         u.is_active AS isActive,
         u.created_at AS createdAt,
         COALESCE((
           SELECT SUM(ws.valid_record_count)
           FROM work_submissions ws
           WHERE ws.employee_id = u.id AND ws.submission_date = ?
         ), 0) AS dailySubmissions,
         COALESCE((
           SELECT SUM(ws.valid_record_count)
           FROM work_submissions ws
           WHERE ws.employee_id = u.id AND substr(ws.submission_date, 1, 7) = ?
         ), 0) AS monthlySubmissions,
         COALESCE((
           SELECT SUM(ws.valid_record_count)
           FROM work_submissions ws
           WHERE ws.employee_id = u.id
         ), 0) AS totalSubmissions,
         COALESCE((
           SELECT COUNT(DISTINCT ws.submission_date)
           FROM work_submissions ws
           WHERE ws.employee_id = u.id AND substr(ws.submission_date, 1, 7) = ?
         ), 0) AS activeDays
       FROM users u
       WHERE u.role = 'employee'
       ORDER BY u.nickname ASC`
    )
    .all(today, monthPrefix, monthPrefix) as Array<{
    id: string;
    username: string;
    nickname: string;
    isActive: number;
    createdAt: string;
    dailySubmissions: number;
    monthlySubmissions: number;
    totalSubmissions: number;
    activeDays: number;
  }>;

  const employees = rows.map((r) => {
    const avgPerActiveDay =
      r.activeDays > 0 ? Math.round((r.monthlySubmissions / r.activeDays) * 10) / 10 : 0;
    return {
      id: r.id,
      username: r.username,
      nickname: r.nickname,
      isActive: r.isActive === 1,
      createdAt: r.createdAt,
      dailySubmissions: r.dailySubmissions,
      monthlySubmissions: r.monthlySubmissions,
      totalSubmissions: r.totalSubmissions,
      activeDays: r.activeDays,
      monthlyPerformance:
        r.activeDays > 0
          ? `${r.activeDays} active day${r.activeDays === 1 ? "" : "s"} (avg ${avgPerActiveDay}/day)`
          : "No submissions",
    };
  });

  const companyDailyTotal = employees.reduce((s, e) => s + e.dailySubmissions, 0);
  const companyMonthlyTotal = employees.reduce((s, e) => s + e.monthlySubmissions, 0);
  const companyAllTimeTotal = employees.reduce((s, e) => s + e.totalSubmissions, 0);

  return {
    year,
    month,
    monthName: MONTH_NAMES[month - 1],
    employees,
    companyDailyTotal,
    companyMonthlyTotal,
    companyAllTimeTotal,
  };
}

export function getAdminMonthlyEmployeeReport(
  actor: SessionUser,
  employeeId: string,
  year: number,
  month: number
) {
  assertAdmin(actor);

  const db = getDb();
  const emp = db
    .prepare(
      `SELECT id, username, nickname, is_active AS isActive
       FROM users
       WHERE id = ? AND role = 'employee'`
    )
    .get(employeeId) as
    | { id: string; username: string; nickname: string; isActive: number }
    | undefined;

  if (!emp) return null;

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const monthName = MONTH_NAMES[month - 1];
  const daysInMonth = new Date(year, month, 0).getDate();

  const dailyRows = db
    .prepare(
      `SELECT submission_date AS date, COALESCE(SUM(valid_record_count), 0) AS total
       FROM work_submissions
       WHERE employee_id = ? AND substr(submission_date, 1, 7) = ?
       GROUP BY submission_date`
    )
    .all(employeeId, monthPrefix) as Array<{ date: string; total: number }>;

  const countByDate = new Map(dailyRows.map((r) => [r.date, r.total]));
  const days: Array<{
    isoDate: string;
    label: string;
    dailySubmissions: number | null;
    total: number | null;
  }> = [];

  let totalMonthlySubmissions = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const isoDate = `${monthPrefix}-${String(day).padStart(2, "0")}`;
    const val = countByDate.get(isoDate) ?? 0;
    totalMonthlySubmissions += val;
    days.push({
      isoDate,
      label: `${day} ${monthName}`,
      dailySubmissions: val > 0 ? val : null,
      total: val > 0 ? val : null,
    });
  }

  return {
    employee: {
      id: emp.id,
      username: emp.username,
      nickname: emp.nickname,
      isActive: emp.isActive === 1,
    },
    year,
    month,
    monthName,
    days,
    totalMonthlySubmissions,
  };
}

export function getAdminAllEmployeesMonthlyReport(
  actor: SessionUser,
  year: number,
  month: number
) {
  assertAdmin(actor);

  const overview = getAdminEmployeesOverview(actor, year, month);
  const db = getDb();
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const monthName = MONTH_NAMES[month - 1];
  const daysInMonth = new Date(year, month, 0).getDate();

  const dailyRows = db
    .prepare(
      `SELECT submission_date AS date, COALESCE(SUM(valid_record_count), 0) AS total
       FROM work_submissions
       WHERE substr(submission_date, 1, 7) = ?
       GROUP BY submission_date`
    )
    .all(monthPrefix) as Array<{ date: string; total: number }>;

  const countByDate = new Map(dailyRows.map((r) => [r.date, r.total]));
  const days: Array<{
    isoDate: string;
    label: string;
    dailySubmissions: number | null;
    total: number | null;
  }> = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const isoDate = `${monthPrefix}-${String(day).padStart(2, "0")}`;
    const val = countByDate.get(isoDate) ?? 0;
    days.push({
      isoDate,
      label: `${day} ${monthName}`,
      dailySubmissions: val > 0 ? val : null,
      total: val > 0 ? val : null,
    });
  }

  return {
    ...overview,
    days,
  };
}

export function adminCreateEmployee(
  actor: SessionUser,
  input: { nickname: string; username: string; password: string }
) {
  assertAdmin(actor);

  const nickname = input.nickname.trim();
  const username = input.username.trim().toLowerCase();
  const password = input.password;

  if (!nickname || !username || !password) {
    return {
      ok: false as const,
      status: 400,
      error: "Nickname, Username, and Password are required.",
    };
  }
  if (password.length < 4) {
    return {
      ok: false as const,
      status: 400,
      error: "Password must be at least 4 characters.",
    };
  }

  const db = getDb();
  const dupUser = db
    .prepare("SELECT id FROM users WHERE LOWER(username) = ?")
    .get(username);
  if (dupUser) {
    return {
      ok: false as const,
      status: 409,
      error: "This Username is already in use.",
    };
  }

  const dupNick = db
    .prepare("SELECT id FROM users WHERE LOWER(nickname) = ?")
    .get(nickname.toLowerCase());
  if (dupNick) {
    return {
      ok: false as const,
      status: 409,
      error: "This Nickname is already assigned to another employee.",
    };
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, username, password_hash, role, nickname, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 'employee', ?, 1, ?, ?)`
  ).run(id, username, hashPassword(password), nickname, now, now);

  return {
    ok: true as const,
    employee: { id, username, nickname, isActive: true },
  };
}

export function adminUpdateEmployee(
  actor: SessionUser,
  employeeId: string,
  input: { isActive?: boolean; password?: string; nickname?: string }
) {
  assertAdmin(actor);

  const db = getDb();
  const emp = db
    .prepare("SELECT id, nickname, is_active FROM users WHERE id = ? AND role = 'employee'")
    .get(employeeId) as { id: string; nickname: string; is_active: number } | undefined;

  if (!emp) {
    return { ok: false as const, status: 404, error: "Employee not found." };
  }

  const now = new Date().toISOString();
  const nextActive =
    input.isActive !== undefined ? (input.isActive ? 1 : 0) : emp.is_active;
  const nextNickname = input.nickname ? input.nickname.trim() : emp.nickname;

  if (nextNickname.toLowerCase() !== emp.nickname.toLowerCase()) {
    const dupNick = db
      .prepare("SELECT id FROM users WHERE LOWER(nickname) = ? AND id != ?")
      .get(nextNickname.toLowerCase(), employeeId);
    if (dupNick) {
      return {
        ok: false as const,
        status: 409,
        error: "Another employee already has this Nickname.",
      };
    }
  }

  if (input.password && input.password.length > 0) {
    if (input.password.length < 4) {
      return {
        ok: false as const,
        status: 400,
        error: "Password must be at least 4 characters.",
      };
    }
    db.prepare(
      `UPDATE users SET nickname = ?, is_active = ?, password_hash = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextNickname, nextActive, hashPassword(input.password), now, employeeId);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(employeeId);
  } else {
    db.prepare(
      `UPDATE users SET nickname = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextNickname, nextActive, now, employeeId);
    if (nextActive === 0) {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(employeeId);
    }
  }

  return { ok: true as const };
}
