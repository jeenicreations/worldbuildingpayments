import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { generateToken, sha256, verifyPassword } from "./crypto";

export const SESSION_COOKIE_NAME = "sdwt_session";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface SessionUser {
  userId: string;
  username: string;
  role: "admin" | "employee";
  nickname: string | null;
  isActive: boolean;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const rawToken = generateToken(32);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + SEVEN_DAYS_MS);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, tokenHash, expiresAt.toISOString(), now);

  return { token: rawToken, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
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

  const db = getDb();
  const tokenHash = sha256(rawToken);
  const row = db
    .prepare(
      `SELECT s.expires_at, u.id AS user_id, u.username, u.role, u.nickname, u.is_active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        expires_at: string;
        user_id: string;
        username: string;
        role: "admin" | "employee";
        nickname: string | null;
        is_active: number;
      }
    | undefined;

  if (!row || row.is_active !== 1) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }

  return {
    userId: row.user_id,
    username: row.username,
    role: row.role,
    nickname: row.nickname,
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

export function revokeUserSessions(userId: string) {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export function authenticateUser(username: string, password: string) {
  const db = getDb();
  const normalized = username.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT id, username, password_hash, role, nickname, is_active
       FROM users
       WHERE LOWER(username) = ?`
    )
    .get(normalized) as
    | {
        id: string;
        username: string;
        password_hash: string;
        role: "admin" | "employee";
        nickname: string | null;
        is_active: number;
      }
    | undefined;

  if (!row) {
    return { ok: false as const, error: "Invalid username or password." };
  }
  if (row.is_active !== 1) {
    return {
      ok: false as const,
      error: "This account is deactivated. Contact Admin.",
    };
  }
  if (!verifyPassword(password, row.password_hash)) {
    return { ok: false as const, error: "Invalid username or password." };
  }

  return {
    ok: true as const,
    user: {
      userId: row.id,
      username: row.username,
      role: row.role,
      nickname: row.nickname,
      isActive: row.is_active === 1,
    } satisfies SessionUser,
  };
}
