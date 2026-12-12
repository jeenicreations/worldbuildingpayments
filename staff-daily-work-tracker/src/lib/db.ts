import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./crypto";

declare global {
  var __sdwtDb: DatabaseSync | undefined;
}

function getDbPath(): string {
  if (process.env.WORKTRACKER_DB_PATH) {
    return process.env.WORKTRACKER_DB_PATH;
  }
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "worktracker.db");
  }
  return path.join(process.cwd(), "data", "worktracker.db");
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'employee')),
      nickname TEXT UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS work_submissions (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      employee_nickname TEXT NOT NULL,
      submission_date TEXT NOT NULL,
      submission_time TEXT NOT NULL,
      valid_record_count INTEGER NOT NULL CHECK (valid_record_count > 0),
      idempotency_key TEXT UNIQUE NOT NULL,
      payload_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(employee_id, submission_date, payload_hash)
    );

    -- Database-level immutability: previous submission records cannot be edited or deleted
    CREATE TRIGGER IF NOT EXISTS prevent_submission_update
    BEFORE UPDATE ON work_submissions
    BEGIN
      SELECT RAISE(ABORT, 'Previous submission records cannot be modified.');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_submission_delete
    BEFORE DELETE ON work_submissions
    BEGIN
      SELECT RAISE(ABORT, 'Previous submission records cannot be deleted.');
    END;

    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_submissions_emp_date ON work_submissions(employee_id, submission_date);
    CREATE INDEX IF NOT EXISTS idx_submissions_date ON work_submissions(submission_date);
  `);
}

function ensureAdminOnlyInitialState(db: DatabaseSync) {
  // Mandatory empty initial state:
  // Zero employees, zero submissions, zero sample data. Only the single Admin login exists.
  const adminExists = db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .get() as { id: string } | undefined;

  if (adminExists) return;

  const adminUsername = (process.env.ADMIN_USERNAME || "a@gmail.com").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "ethan9999";
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, username, password_hash, role, nickname, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 'admin', NULL, 1, ?, ?)`
  ).run(crypto.randomUUID(), adminUsername, hashPassword(adminPassword), now, now);
}

export function getDb(): DatabaseSync {
  if (globalThis.__sdwtDb) {
    return globalThis.__sdwtDb;
  }

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  ensureAdminOnlyInitialState(db);
  globalThis.__sdwtDb = db;
  return db;
}
