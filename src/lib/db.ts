import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./crypto";

declare global {
  var __wbsDb: DatabaseSync | undefined;
}

function getDbPath(): string {
  if (process.env.WBS_DB_PATH) {
    return process.env.WBS_DB_PATH;
  }
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "wbs.db");
  }
  return path.join(process.cwd(), "data", "wbs.db");
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'employee')),
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      employee_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      joining_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('active', 'inactive')),
      sheets_sync_status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      user_agent TEXT
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      transaction_id TEXT UNIQUE NOT NULL,
      idempotency_key TEXT UNIQUE,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
      recorded_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      client_name TEXT NOT NULL,
      payment_date TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_type TEXT NOT NULL CHECK (payment_type IN ('Client Payment Received', 'Cash', 'UPI', 'Bank Transfer', 'Other')),
      notes TEXT NOT NULL DEFAULT '',
      sheets_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sheets_sync_status IN ('pending', 'synced', 'failed')),
      sheets_sync_error TEXT,
      sheets_synced_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS adjustments (
      id TEXT PRIMARY KEY,
      adjustment_id TEXT UNIQUE NOT NULL,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
      type TEXT NOT NULL CHECK (type IN ('plus', 'minus')),
      amount REAL NOT NULL CHECK (amount > 0),
      reason TEXT NOT NULL,
      adjustment_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
      created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_by_name TEXT NOT NULL,
      approved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      approved_by_name TEXT,
      approved_at TEXT,
      review_note TEXT,
      sheets_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sheets_sync_status IN ('pending', 'synced', 'failed', 'skipped')),
      sheets_sync_error TEXT,
      sheets_synced_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS google_sheets_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      spreadsheet_id TEXT NOT NULL DEFAULT '',
      service_account_email TEXT NOT NULL DEFAULT '',
      private_key_encrypted TEXT NOT NULL DEFAULT '',
      auto_sync INTEGER NOT NULL DEFAULT 1,
      last_sync_at TEXT,
      last_sync_status TEXT NOT NULL DEFAULT 'not_configured',
      last_sync_message TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id TEXT PRIMARY KEY,
      sync_type TEXT NOT NULL,
      status TEXT NOT NULL,
      records_synced INTEGER NOT NULL DEFAULT 0,
      message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_payments_employee_date ON payments(employee_id, payment_date DESC);
    CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date DESC);
    CREATE INDEX IF NOT EXISTS idx_adjustments_employee_date ON adjustments(employee_id, adjustment_date DESC);
    CREATE INDEX IF NOT EXISTS idx_adjustments_status ON adjustments(status);
  `);
}

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function seedInitialData(db: DatabaseSync) {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const now = new Date().toISOString();

  // Ensure config singleton exists
  db.prepare(
    `INSERT OR IGNORE INTO google_sheets_config (id, spreadsheet_id, service_account_email, private_key_encrypted, auto_sync, last_sync_status, updated_at)
     VALUES (1, '', '', '', 1, 'not_configured', ?)`
  ).run(now);

  const adminUserId = crypto.randomUUID();
  const adminEmpId = crypto.randomUUID();

  const emp1UserId = crypto.randomUUID();
  const emp1Id = crypto.randomUUID();

  const emp2UserId = crypto.randomUUID();
  const emp2Id = crypto.randomUUID();

  const emp3UserId = crypto.randomUUID();
  const emp3Id = crypto.randomUUID();

  const insertUser = db.prepare(
    `INSERT INTO users (id, email, password_hash, role, name, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
  );

  const insertEmployee = db.prepare(
    `INSERT INTO employees (id, user_id, employee_code, name, email, joining_date, status, sheets_sync_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', 'pending', ?, ?)`
  );

  insertUser.run(
    adminUserId,
    "admin@worldbuildingstaff.com",
    hashPassword("Admin@1234"),
    "admin",
    "System Administrator",
    now,
    now
  );
  insertEmployee.run(
    adminEmpId,
    adminUserId,
    "WBS-000",
    "System Administrator",
    "admin@worldbuildingstaff.com",
    "2025-01-01",
    now,
    now
  );

  insertUser.run(
    emp1UserId,
    "aarav@worldbuildingstaff.com",
    hashPassword("Staff@1234"),
    "employee",
    "Aarav Sharma",
    now,
    now
  );
  insertEmployee.run(
    emp1Id,
    emp1UserId,
    "WBS-001",
    "Aarav Sharma",
    "aarav@worldbuildingstaff.com",
    "2025-03-15",
    now,
    now
  );

  insertUser.run(
    emp2UserId,
    "priya@worldbuildingstaff.com",
    hashPassword("Staff@1234"),
    "employee",
    "Priya Patel",
    now,
    now
  );
  insertEmployee.run(
    emp2Id,
    emp2UserId,
    "WBS-002",
    "Priya Patel",
    "priya@worldbuildingstaff.com",
    "2025-06-01",
    now,
    now
  );

  insertUser.run(
    emp3UserId,
    "rohan@worldbuildingstaff.com",
    hashPassword("Staff@1234"),
    "employee",
    "Rohan Verma",
    now,
    now
  );
  insertEmployee.run(
    emp3Id,
    emp3UserId,
    "WBS-003",
    "Rohan Verma",
    "rohan@worldbuildingstaff.com",
    "2026-01-10",
    now,
    now
  );

  const insertPayment = db.prepare(
    `INSERT INTO payments (
      id, transaction_id, idempotency_key, employee_id, recorded_by_user_id,
      client_name, payment_date, description, amount, payment_type, notes,
      sheets_sync_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  );

  const today = daysAgoISO(0);
  const d1 = daysAgoISO(1);
  const d3 = daysAgoISO(3);
  const d7 = daysAgoISO(7);
  const d14 = daysAgoISO(14);

  insertPayment.run(
    crypto.randomUUID(),
    "TXN-20261201-1001",
    "seed-txn-1",
    emp1Id,
    emp1UserId,
    "Apex Builders Pvt Ltd",
    today,
    "Monthly site supervision retainer",
    45000,
    "Bank Transfer",
    "NEFT ref #88412",
    now
  );

  insertPayment.run(
    crypto.randomUUID(),
    "TXN-20261201-1002",
    "seed-txn-2",
    emp2Id,
    emp2UserId,
    "Horizon Infra Developers",
    today,
    "Client milestone collection",
    32500,
    "UPI",
    "Paid via corporate UPI",
    now
  );

  insertPayment.run(
    crypto.randomUUID(),
    "TXN-20261201-1003",
    "seed-txn-3",
    emp1Id,
    emp1UserId,
    "Metro Skyline Towers",
    d1,
    "Phase 2 consultancy payment",
    28000,
    "Client Payment Received",
    "Receipt issued",
    now
  );

  insertPayment.run(
    crypto.randomUUID(),
    "TXN-20261201-1004",
    "seed-txn-4",
    emp3Id,
    emp3UserId,
    "Greenfield Estates",
    d3,
    "On-site audit collection",
    19500,
    "Cash",
    "Deposited to office desk",
    now
  );

  insertPayment.run(
    crypto.randomUUID(),
    "TXN-20261201-1005",
    "seed-txn-5",
    emp2Id,
    emp2UserId,
    "BlueStone Constructions",
    d7,
    "Structural staffing invoice #412",
    54000,
    "Bank Transfer",
    "RTGS settled",
    now
  );

  insertPayment.run(
    crypto.randomUUID(),
    "TXN-20261201-1006",
    "seed-txn-6",
    emp3Id,
    emp3UserId,
    "Crescent Commercial Hub",
    d14,
    "Safety inspection collection",
    15000,
    "UPI",
    "Settled on arrival",
    now
  );

  const insertAdjustment = db.prepare(
    `INSERT INTO adjustments (
      id, adjustment_id, employee_id, type, amount, reason, adjustment_date,
      status, created_by_user_id, created_by_name, approved_by_user_id, approved_by_name,
      approved_at, review_note, sheets_sync_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  );

  insertAdjustment.run(
    crypto.randomUUID(),
    "ADJ-20261201-2001",
    emp1Id,
    "plus",
    3500,
    "Weekend site visit incentive",
    d1,
    "approved",
    adminUserId,
    "System Administrator",
    adminUserId,
    "System Administrator",
    now,
    "Approved by management",
    now
  );

  insertAdjustment.run(
    crypto.randomUUID(),
    "ADJ-20261201-2002",
    emp2Id,
    "minus",
    1200,
    "Travel advance recovery",
    d3,
    "approved",
    adminUserId,
    "System Administrator",
    adminUserId,
    "System Administrator",
    now,
    "Adjusted against advance",
    now
  );

  insertAdjustment.run(
    crypto.randomUUID(),
    "ADJ-20261201-2003",
    emp1Id,
    "plus",
    1800,
    "Client overtime reimbursement",
    today,
    "pending",
    emp1UserId,
    "Aarav Sharma",
    null,
    null,
    null,
    null,
    now
  );
}

function ensurePrimaryAdminAccount(db: DatabaseSync) {
  const existing = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = ?")
    .get("a@gmail.com") as { id: string } | undefined;

  if (existing) return;

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  const empId = crypto.randomUUID();

  const adminPassword = process.env.ADMIN_PASSWORD || "ethan9999";

  db.prepare(
    `INSERT INTO users (id, email, password_hash, role, name, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 'admin', ?, 1, ?, ?)`
  ).run(userId, "a@gmail.com", hashPassword(adminPassword), "Admin", now, now);

  db.prepare(
    `INSERT INTO employees (id, user_id, employee_code, name, email, joining_date, status, sheets_sync_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', 'pending', ?, ?)`
  ).run(empId, userId, "WBS-ADMIN", "Admin", "a@gmail.com", "2025-01-01", now, now);
}

export function getDb(): DatabaseSync {
  if (globalThis.__wbsDb) {
    return globalThis.__wbsDb;
  }

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  seedInitialData(db);
  ensurePrimaryAdminAccount(db);
  globalThis.__wbsDb = db;
  return db;
}

export function getDbFilePath(): string {
  return getDbPath();
}
