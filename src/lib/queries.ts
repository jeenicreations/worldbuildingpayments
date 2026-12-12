import { getDb } from "./db";
import { currentMonthISO, todayISO } from "./format";
import type {
  AdjustmentRecord,
  DashboardSummary,
  EmployeeRecord,
  LedgerRow,
  PaymentRecord,
  SessionUser,
} from "./types";

export function getDashboardSummary(user: SessionUser): DashboardSummary {
  const db = getDb();
  const today = todayISO();
  const month = currentMonthISO();
  const isAdmin = user.role === "admin";
  const scopedEmpId = isAdmin ? null : user.employeeId;

  const empCounts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN e.status = 'active' THEN 1 ELSE 0 END) AS active
       FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE u.role = 'employee'`
    )
    .get() as { total: number; active: number | null };

  const payWhere = scopedEmpId ? "WHERE employee_id = ?" : "";
  const payParams = scopedEmpId ? [scopedEmpId] : [];

  const payAgg = db
    .prepare(
      `SELECT
         COALESCE(SUM(amount), 0) AS total_payments,
         COALESCE(SUM(CASE WHEN payment_date = ? THEN amount ELSE 0 END), 0) AS today_payments,
         COALESCE(SUM(CASE WHEN substr(payment_date, 1, 7) = ? THEN amount ELSE 0 END), 0) AS month_payments,
         COUNT(*) AS tx_count
       FROM payments
       ${payWhere}`
    )
    .get(today, month, ...payParams) as {
    total_payments: number;
    today_payments: number;
    month_payments: number;
    tx_count: number;
  };

  const adjWhere = scopedEmpId ? "WHERE employee_id = ?" : "";
  const adjAgg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'approved' AND type = 'plus' THEN amount ELSE 0 END), 0) AS total_plus,
         COALESCE(SUM(CASE WHEN status = 'approved' AND type = 'minus' THEN amount ELSE 0 END), 0) AS total_minus,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count
       FROM adjustments
       ${adjWhere}`
    )
    .get(...payParams) as {
    total_plus: number;
    total_minus: number;
    pending_count: number | null;
  };

  const totalAdjustmentsNet = adjAgg.total_plus - adjAgg.total_minus;
  const netTotalCollections = payAgg.total_payments + totalAdjustmentsNet;

  return {
    totalEmployees: empCounts.total ?? 0,
    activeEmployees: empCounts.active ?? 0,
    totalClientPayments: payAgg.total_payments ?? 0,
    totalPaymentsToday: payAgg.today_payments ?? 0,
    totalPaymentsThisMonth: payAgg.month_payments ?? 0,
    totalPlusAdjustments: adjAgg.total_plus ?? 0,
    totalMinusAdjustments: adjAgg.total_minus ?? 0,
    totalAdjustmentsNet,
    pendingAdjustmentsCount: adjAgg.pending_count ?? 0,
    netTotalCollections,
    transactionCount: payAgg.tx_count ?? 0,
  };
}

export function getEmployees(search?: string, includeAdmins = false): EmployeeRecord[] {
  const db = getDb();
  const term = search?.trim().toLowerCase() ?? "";

  const rows = db
    .prepare(
      `SELECT
         e.id,
         e.user_id AS userId,
         e.employee_code AS employeeCode,
         e.name,
         e.email,
         e.joining_date AS joiningDate,
         e.status,
         e.sheets_sync_status AS sheetsSyncStatus,
         e.created_at AS createdAt,
         e.updated_at AS updatedAt,
         COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.employee_id = e.id), 0) AS totalPayments,
         COALESCE((SELECT COUNT(*) FROM payments p WHERE p.employee_id = e.id), 0) AS transactionCount,
         COALESCE((SELECT SUM(a.amount) FROM adjustments a WHERE a.employee_id = e.id AND a.status = 'approved' AND a.type = 'plus'), 0) AS totalPlus,
         COALESCE((SELECT SUM(a.amount) FROM adjustments a WHERE a.employee_id = e.id AND a.status = 'approved' AND a.type = 'minus'), 0) AS totalMinus
       FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE (? = 1 OR u.role = 'employee')
         AND (? = '' OR LOWER(e.name) LIKE ? OR LOWER(e.email) LIKE ? OR LOWER(e.employee_code) LIKE ?)
       ORDER BY e.employee_code ASC`
    )
    .all(
      includeAdmins ? 1 : 0,
      term,
      `%${term}%`,
      `%${term}%`,
      `%${term}%`
    ) as Array<
    Omit<EmployeeRecord, "netTotal"> & {
      totalPayments: number;
      totalPlus: number;
      totalMinus: number;
      transactionCount: number;
    }
  >;

  return rows.map((r) => ({
    ...r,
    netTotal: r.totalPayments + r.totalPlus - r.totalMinus,
  }));
}

export function getEmployeeSummaryById(employeeId: string) {
  const db = getDb();

  const employee = db
    .prepare(
      `SELECT
         e.id,
         e.user_id AS userId,
         e.employee_code AS employeeCode,
         e.name,
         e.email,
         e.joining_date AS joiningDate,
         e.status,
         e.sheets_sync_status AS sheetsSyncStatus,
         e.created_at AS createdAt,
         e.updated_at AS updatedAt
       FROM employees e
       WHERE e.id = ?`
    )
    .get(employeeId) as EmployeeRecord | undefined;

  if (!employee) return null;

  const payments = getPayments({ employeeId });
  const adjustments = getAdjustments({ employeeId });

  const totalPayments = payments.reduce((sum, p) => sum + p.amount, 0);
  const totalPlus = adjustments
    .filter((a) => a.status === "approved" && a.type === "plus")
    .reduce((sum, a) => sum + a.amount, 0);
  const totalMinus = adjustments
    .filter((a) => a.status === "approved" && a.type === "minus")
    .reduce((sum, a) => sum + a.amount, 0);
  const netTotal = totalPayments + totalPlus - totalMinus;

  // Daily history aggregation
  const dailyMap = new Map<
    string,
    { date: string; payments: number; plus: number; minus: number; net: number; count: number }
  >();
  for (const p of payments) {
    const entry = dailyMap.get(p.paymentDate) ?? {
      date: p.paymentDate,
      payments: 0,
      plus: 0,
      minus: 0,
      net: 0,
      count: 0,
    };
    entry.payments += p.amount;
    entry.net += p.amount;
    entry.count += 1;
    dailyMap.set(p.paymentDate, entry);
  }
  for (const a of adjustments) {
    if (a.status !== "approved") continue;
    const entry = dailyMap.get(a.adjustmentDate) ?? {
      date: a.adjustmentDate,
      payments: 0,
      plus: 0,
      minus: 0,
      net: 0,
      count: 0,
    };
    if (a.type === "plus") {
      entry.plus += a.amount;
      entry.net += a.amount;
    } else {
      entry.minus += a.amount;
      entry.net -= a.amount;
    }
    entry.count += 1;
    dailyMap.set(a.adjustmentDate, entry);
  }

  // Monthly history aggregation
  const monthlyMap = new Map<
    string,
    { month: string; payments: number; plus: number; minus: number; net: number; count: number }
  >();
  for (const day of dailyMap.values()) {
    const monthKey = day.date.slice(0, 7);
    const entry = monthlyMap.get(monthKey) ?? {
      month: monthKey,
      payments: 0,
      plus: 0,
      minus: 0,
      net: 0,
      count: 0,
    };
    entry.payments += day.payments;
    entry.plus += day.plus;
    entry.minus += day.minus;
    entry.net += day.net;
    entry.count += day.count;
    monthlyMap.set(monthKey, entry);
  }

  return {
    employee: {
      ...employee,
      totalPayments,
      totalPlus,
      totalMinus,
      netTotal,
      transactionCount: payments.length,
    },
    payments,
    adjustments,
    dailyHistory: Array.from(dailyMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    monthlyHistory: Array.from(monthlyMap.values()).sort((a, b) =>
      b.month.localeCompare(a.month)
    ),
  };
}

export function getPayments(filters?: {
  employeeId?: string;
  searchEmployee?: string;
  searchClient?: string;
  date?: string;
  month?: string;
}): PaymentRecord[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters?.employeeId) {
    conditions.push("p.employee_id = ?");
    params.push(filters.employeeId);
  }
  if (filters?.searchEmployee?.trim()) {
    const q = `%${filters.searchEmployee.trim().toLowerCase()}%`;
    conditions.push("(LOWER(e.name) LIKE ? OR LOWER(e.employee_code) LIKE ?)");
    params.push(q, q);
  }
  if (filters?.searchClient?.trim()) {
    const q = `%${filters.searchClient.trim().toLowerCase()}%`;
    conditions.push("(LOWER(p.client_name) LIKE ? OR LOWER(p.transaction_id) LIKE ?)");
    params.push(q, q);
  }
  if (filters?.date?.trim()) {
    conditions.push("p.payment_date = ?");
    params.push(filters.date.trim());
  }
  if (filters?.month?.trim()) {
    conditions.push("substr(p.payment_date, 1, 7) = ?");
    params.push(filters.month.trim());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT
         p.id,
         p.transaction_id AS transactionId,
         p.employee_id AS employeeId,
         e.employee_code AS employeeCode,
         e.name AS employeeName,
         p.recorded_by_user_id AS recordedByUserId,
         p.client_name AS clientName,
         p.payment_date AS paymentDate,
         p.description,
         p.amount,
         p.payment_type AS paymentType,
         p.notes,
         p.sheets_sync_status AS sheetsSyncStatus,
         p.sheets_sync_error AS sheetsSyncError,
         p.sheets_synced_at AS sheetsSyncedAt,
         p.created_at AS createdAt
       FROM payments p
       JOIN employees e ON e.id = p.employee_id
       ${whereClause}
       ORDER BY p.payment_date DESC, p.created_at DESC`
    )
    .all(...params) as unknown as PaymentRecord[];

  return rows.map((r) => ({ ...r }));
}

export function getAdjustments(filters?: {
  employeeId?: string;
  status?: string;
  date?: string;
  month?: string;
}): AdjustmentRecord[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters?.employeeId) {
    conditions.push("a.employee_id = ?");
    params.push(filters.employeeId);
  }
  if (filters?.status) {
    conditions.push("a.status = ?");
    params.push(filters.status);
  }
  if (filters?.date?.trim()) {
    conditions.push("a.adjustment_date = ?");
    params.push(filters.date.trim());
  }
  if (filters?.month?.trim()) {
    conditions.push("substr(a.adjustment_date, 1, 7) = ?");
    params.push(filters.month.trim());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT
         a.id,
         a.adjustment_id AS adjustmentId,
         a.employee_id AS employeeId,
         e.employee_code AS employeeCode,
         e.name AS employeeName,
         a.type,
         a.amount,
         a.reason,
         a.adjustment_date AS adjustmentDate,
         a.status,
         a.created_by_user_id AS createdByUserId,
         a.created_by_name AS createdByName,
         a.approved_by_user_id AS approvedByUserId,
         a.approved_by_name AS approvedByName,
         a.approved_at AS approvedAt,
         a.review_note AS reviewNote,
         a.sheets_sync_status AS sheetsSyncStatus,
         a.sheets_sync_error AS sheetsSyncError,
         a.sheets_synced_at AS sheetsSyncedAt,
         a.created_at AS createdAt
       FROM adjustments a
       JOIN employees e ON e.id = a.employee_id
       ${whereClause}
       ORDER BY a.adjustment_date DESC, a.created_at DESC`
    )
    .all(...params) as unknown as AdjustmentRecord[];

  return rows.map((r) => ({ ...r }));
}

export function getLedgerRows(filters: {
  employeeId?: string;
  searchEmployee?: string;
  searchClient?: string;
  date?: string;
  month?: string;
  sortBy?: "date_desc" | "date_asc" | "amount_desc" | "amount_asc";
}): LedgerRow[] {
  const payments = getPayments({
    employeeId: filters.employeeId,
    searchEmployee: filters.searchEmployee,
    searchClient: filters.searchClient,
    date: filters.date,
    month: filters.month,
  });

  // Adjustments are included when not filtering strictly by a specific client name unless client query matches reason/employee
  const adjustments = getAdjustments({
    employeeId: filters.employeeId,
    date: filters.date,
    month: filters.month,
  }).filter((a) => {
    if (a.status !== "approved") return false;
    if (filters.searchEmployee?.trim()) {
      const q = filters.searchEmployee.trim().toLowerCase();
      if (
        !a.employeeName.toLowerCase().includes(q) &&
        !a.employeeCode.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    if (filters.searchClient?.trim()) {
      const q = filters.searchClient.trim().toLowerCase();
      if (
        !a.reason.toLowerCase().includes(q) &&
        !a.adjustmentId.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const rows: LedgerRow[] = [
    ...payments.map((p) => ({
      rowId: `pay-${p.id}`,
      kind: "payment" as const,
      referenceId: p.transactionId,
      date: p.paymentDate,
      employeeId: p.employeeId,
      employeeCode: p.employeeCode,
      employeeName: p.employeeName,
      clientName: p.clientName,
      description: p.description,
      paymentType: p.paymentType,
      paymentAmount: p.amount,
      plusAmount: 0,
      minusAmount: 0,
      netImpact: p.amount,
      status: "recorded",
      sheetsSyncStatus: p.sheetsSyncStatus,
      createdByName: p.employeeName,
      createdAt: p.createdAt,
    })),
    ...adjustments.map((a) => ({
      rowId: `adj-${a.id}`,
      kind: "adjustment" as const,
      referenceId: a.adjustmentId,
      date: a.adjustmentDate,
      employeeId: a.employeeId,
      employeeCode: a.employeeCode,
      employeeName: a.employeeName,
      clientName: a.type === "plus" ? `Adjustment (+): ${a.reason}` : `Adjustment (-): ${a.reason}`,
      description: a.reason,
      paymentType: a.type === "plus" ? "Plus Adjustment" : "Minus Adjustment",
      paymentAmount: 0,
      plusAmount: a.type === "plus" ? a.amount : 0,
      minusAmount: a.type === "minus" ? a.amount : 0,
      netImpact: a.type === "plus" ? a.amount : -a.amount,
      status: a.status,
      sheetsSyncStatus: a.sheetsSyncStatus,
      createdByName: a.createdByName,
      createdAt: a.createdAt,
    })),
  ];

  const sortBy = filters.sortBy || "date_desc";
  rows.sort((a, b) => {
    if (sortBy === "amount_desc") return b.netImpact - a.netImpact;
    if (sortBy === "amount_asc") return a.netImpact - b.netImpact;
    if (sortBy === "date_asc") {
      return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
    }
    return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
  });

  return rows;
}

export function getMonthlyStats(employeeId?: string) {
  const db = getDb();
  const params = employeeId ? [employeeId] : [];
  const payWhere = employeeId ? "WHERE employee_id = ?" : "";
  const adjWhere = employeeId ? "AND employee_id = ?" : "";

  const payMonthly = db
    .prepare(
      `SELECT substr(payment_date, 1, 7) AS month, COALESCE(SUM(amount), 0) AS total
       FROM payments ${payWhere}
       GROUP BY substr(payment_date, 1, 7)
       ORDER BY month DESC
       LIMIT 6`
    )
    .all(...params) as Array<{ month: string; total: number }>;

  const adjMonthly = db
    .prepare(
      `SELECT substr(adjustment_date, 1, 7) AS month,
              COALESCE(SUM(CASE WHEN type = 'plus' THEN amount ELSE 0 END), 0) AS plusTotal,
              COALESCE(SUM(CASE WHEN type = 'minus' THEN amount ELSE 0 END), 0) AS minusTotal
       FROM adjustments
       WHERE status = 'approved' ${adjWhere}
       GROUP BY substr(adjustment_date, 1, 7)`
    )
    .all(...params) as Array<{ month: string; plusTotal: number; minusTotal: number }>;

  const adjMap = new Map(adjMonthly.map((a) => [a.month, a]));
  const months = new Set([
    ...payMonthly.map((p) => p.month),
    ...adjMonthly.map((a) => a.month),
  ]);

  return Array.from(months)
    .sort((a, b) => a.localeCompare(b))
    .slice(-6)
    .map((m) => {
      const p = payMonthly.find((x) => x.month === m)?.total ?? 0;
      const a = adjMap.get(m);
      const plus = a?.plusTotal ?? 0;
      const minus = a?.minusTotal ?? 0;
      return {
        month: m,
        payments: p,
        plus,
        minus,
        net: p + plus - minus,
      };
    });
}
