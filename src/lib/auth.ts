import crypto from "node:crypto";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";
import { getDb } from "./db";
import {
  generateToken,
  getAuthSecret,
  hashPassword,
  sha256,
  verifyPassword,
} from "./crypto";
import type { SessionUser } from "./types";

export const SESSION_COOKIE_NAME = "wbs_session";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * ONE_DAY_MS;

interface SignedSessionPayload {
  sid: string;
  uid: string;
  email: string;
  role: "admin" | "employee";
  iat: number;
  exp: number;
}

function signSessionPayload(payload: SignedSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

function verifySessionToken(rawToken: string): SignedSessionPayload | null {
  const dotIdx = rawToken.indexOf(".");
  if (dotIdx <= 0) return null;
  const body = rawToken.slice(0, dotIdx);
  const sig = rawToken.slice(dotIdx + 1);
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(body)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as SignedSessionPayload;
    if (!decoded?.uid || !decoded?.email || !decoded?.exp) return null;
    if (decoded.exp <= Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function createSession(
  userId: string,
  rememberMe: boolean,
  userAgent?: string | null
): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const userRow = db
    .prepare("SELECT id, email, role FROM users WHERE id = ?")
    .get(userId) as
    | { id: string; email: string; role: "admin" | "employee" }
    | undefined;

  if (!userRow) {
    throw new Error("Cannot create session for missing user");
  }

  const sid = generateToken(16);
  const ttl = rememberMe ? THIRTY_DAYS_MS : ONE_DAY_MS;
  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + ttl);

  const token = signSessionPayload({
    sid,
    uid: userRow.id,
    email: userRow.email,
    role: userRow.role,
    iat: nowMs,
    exp: expiresAt.getTime(),
  });

  const tokenHash = sha256(token);
  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, remember_me, expires_at, created_at, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    sid,
    userId,
    tokenHash,
    rememberMe ? 1 : 0,
    expiresAt.toISOString(),
    new Date(nowMs).toISOString(),
    userAgent ?? null
  );

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date, rememberMe: boolean) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(rememberMe ? { expires: expiresAt } : {}),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const payload = verifySessionToken(rawToken);
  if (!payload) return null;

  const db = getDb();

  // Check if user exists & is active in the database (with email fallback for serverless containers)
  const row = db
    .prepare(
      `SELECT
         u.id AS user_id,
         u.email,
         u.name,
         u.role,
         u.is_active,
         e.id AS employee_id,
         e.employee_code,
         e.status AS employee_status
       FROM users u
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE u.id = ? OR LOWER(u.email) = ?
       ORDER BY CASE WHEN u.id = ? THEN 0 ELSE 1 END
       LIMIT 1`
    )
    .get(payload.uid, payload.email.toLowerCase(), payload.uid) as
    | {
        user_id: string;
        email: string;
        name: string;
        role: "admin" | "employee";
        is_active: number;
        employee_id: string | null;
        employee_code: string | null;
        employee_status: string | null;
      }
    | undefined;

  if (!row) return null;
  if (row.is_active !== 1 || row.employee_status === "inactive") return null;

  // On persistent DBs where sessions are tracked locally, reject explicitly revoked sessions
  // (e.g., if user logged out or admin revoked sessions while keeping the cookie).
  if (!process.env.VERCEL) {
    const tokenHash = sha256(rawToken);
    const sessionRow = db
      .prepare("SELECT id, expires_at FROM sessions WHERE token_hash = ?")
      .get(tokenHash) as { id: string; expires_at: string } | undefined;
    if (!sessionRow) return null;
    if (new Date(sessionRow.expires_at).getTime() <= Date.now()) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
      return null;
    }
  }

  return {
    userId: row.user_id,
    email: row.email,
    name: row.name,
    role: row.role,
    employeeId: row.employee_id,
    employeeCode: row.employee_code,
    isActive: row.is_active === 1,
  };
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(rawToken));
  }
  await clearSessionCookie();
}

export function revokeAllUserSessions(userId: string) {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export function authenticateUser(email: string, password: string) {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const user = db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.role, u.name, u.is_active,
              e.id AS employee_id, e.employee_code, e.status AS employee_status
       FROM users u
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE LOWER(u.email) = ?`
    )
    .get(normalizedEmail) as
    | {
        id: string;
        email: string;
        password_hash: string;
        role: "admin" | "employee";
        name: string;
        is_active: number;
        employee_id: string | null;
        employee_code: string | null;
        employee_status: string | null;
      }
    | undefined;

  if (!user) return { ok: false as const, error: "Invalid email or password." };
  if (user.is_active !== 1 || user.employee_status === "inactive") {
    return {
      ok: false as const,
      error: "This account has been deactivated. Contact your administrator.",
    };
  }
  if (!verifyPassword(password, user.password_hash)) {
    return { ok: false as const, error: "Invalid email or password." };
  }

  return { ok: true as const, user };
}

export async function initiatePasswordReset(email: string): Promise<{
  ok: boolean;
  emailSent: boolean;
  devVerificationCode?: string;
  message: string;
}> {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const user = db
    .prepare("SELECT id, email, name, is_active FROM users WHERE LOWER(email) = ?")
    .get(normalizedEmail) as
    | { id: string; email: string; name: string; is_active: number }
    | undefined;

  // Avoid leaking account existence when SMTP is configured
  if (!user || user.is_active !== 1) {
    return {
      ok: true,
      emailSent: false,
      message:
        "If an active account exists for that email, a 6-digit verification code has been issued.",
    };
  }

  const code = String(crypto.randomInt(100000, 999999));
  const rawToken = generateToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);

  // Invalidate previous unused resets for this user
  db.prepare(
    "UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL"
  ).run(now.toISOString(), user.id);

  db.prepare(
    `INSERT INTO password_resets (id, user_id, email, token_hash, code, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    user.id,
    user.email,
    sha256(rawToken),
    sha256(code),
    expiresAt.toISOString(),
    now.toISOString()
  );

  const smtpHost = process.env.SMTP_HOST;
  if (smtpHost) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS || "",
          }
        : undefined,
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || '"WORLD BUILDING STAFF" <no-reply@worldbuildingstaff.com>',
      to: user.email,
      subject: "WORLD BUILDING STAFF — Password Reset Verification Code",
      text: `Hello ${user.name},\n\nYour verification code to reset your password is: ${code}\nThis code expires in 15 minutes.\n\nIf you did not request this, please ignore this email.`,
      html: `<div style="font-family:sans-serif;padding:24px;background:#FFF5F8;border-radius:12px;">
        <h2 style="color:#E91E63;margin:0 0 8px;">WORLD BUILDING STAFF</h2>
        <p>Hello ${user.name},</p>
        <p>Use the verification code below to reset your password (valid for 15 minutes):</p>
        <div style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#E91E63;background:#FFFFFF;padding:12px 20px;border-radius:8px;display:inline-block;border:1px solid #FCE4EC;">${code}</div>
      </div>`,
    });

    return {
      ok: true,
      emailSent: true,
      message: "A 6-digit verification code has been sent to your email address.",
    };
  }

  return {
    ok: true,
    emailSent: false,
    devVerificationCode: process.env.NODE_ENV !== "production" ? code : undefined,
    message:
      process.env.NODE_ENV !== "production"
        ? "SMTP is not configured locally. Use the verification code shown below to complete your reset."
        : "If an active account exists for that email, a verification code has been sent.",
  };
}

export function completePasswordReset(
  email: string,
  code: string,
  newPassword: string
): { ok: boolean; error?: string } {
  if (!newPassword || newPassword.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters long." };
  }

  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const codeHash = sha256(code.trim());
  const now = new Date();

  const resetRow = db
    .prepare(
      `SELECT id, user_id, expires_at, used_at
       FROM password_resets
       WHERE LOWER(email) = ? AND code = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(normalizedEmail, codeHash) as
    | { id: string; user_id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (!resetRow) {
    return { ok: false, error: "Invalid verification code." };
  }
  if (resetRow.used_at) {
    return { ok: false, error: "This verification code has already been used." };
  }
  if (new Date(resetRow.expires_at).getTime() <= now.getTime()) {
    return { ok: false, error: "Verification code has expired. Please request a new one." };
  }

  const newHash = hashPassword(newPassword);
  const nowIso = now.toISOString();

  db.exec("BEGIN");
  try {
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      newHash,
      nowIso,
      resetRow.user_id
    );
    db.prepare("UPDATE password_resets SET used_at = ? WHERE id = ?").run(
      nowIso,
      resetRow.id
    );
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(resetRow.user_id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { ok: true };
}
