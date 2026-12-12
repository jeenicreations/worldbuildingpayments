export type UserRole = "admin" | "employee";

export type EmployeeStatus = "active" | "inactive";

export type PaymentType =
  | "Client Payment Received"
  | "Cash"
  | "UPI"
  | "Bank Transfer"
  | "Other";

export type AdjustmentType = "plus" | "minus";

export type AdjustmentStatus = "pending" | "approved" | "rejected";

export type SheetsSyncStatus = "pending" | "synced" | "failed" | "skipped";

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  employeeId: string | null;
  employeeCode: string | null;
  isActive: boolean;
}

export interface EmployeeRecord {
  id: string;
  userId: string;
  employeeCode: string;
  name: string;
  email: string;
  joiningDate: string;
  status: EmployeeStatus;
  sheetsSyncStatus: string;
  createdAt: string;
  updatedAt: string;
  totalPayments?: number;
  totalPlus?: number;
  totalMinus?: number;
  netTotal?: number;
  transactionCount?: number;
}

export interface PaymentRecord {
  id: string;
  transactionId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  recordedByUserId: string;
  clientName: string;
  paymentDate: string;
  description: string;
  amount: number;
  paymentType: PaymentType;
  notes: string;
  sheetsSyncStatus: SheetsSyncStatus;
  sheetsSyncError: string | null;
  sheetsSyncedAt: string | null;
  createdAt: string;
}

export interface AdjustmentRecord {
  id: string;
  adjustmentId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  type: AdjustmentType;
  amount: number;
  reason: string;
  adjustmentDate: string;
  status: AdjustmentStatus;
  createdByUserId: string;
  createdByName: string;
  approvedByUserId: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  reviewNote: string | null;
  sheetsSyncStatus: SheetsSyncStatus;
  sheetsSyncError: string | null;
  sheetsSyncedAt: string | null;
  createdAt: string;
}

export interface LedgerRow {
  rowId: string;
  kind: "payment" | "adjustment";
  referenceId: string;
  date: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  clientName: string;
  description: string;
  paymentType: string;
  paymentAmount: number;
  plusAmount: number;
  minusAmount: number;
  netImpact: number;
  status: string;
  sheetsSyncStatus: string;
  createdByName: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalEmployees: number;
  activeEmployees: number;
  totalClientPayments: number;
  totalPaymentsToday: number;
  totalPaymentsThisMonth: number;
  totalPlusAdjustments: number;
  totalMinusAdjustments: number;
  totalAdjustmentsNet: number;
  pendingAdjustmentsCount: number;
  netTotalCollections: number;
  transactionCount: number;
}

export interface GoogleSheetsStatus {
  configured: boolean;
  source: "env" | "database" | "none";
  spreadsheetId: string;
  serviceAccountEmail: string;
  hasPrivateKey: boolean;
  autoSync: boolean;
  lastSyncAt: string | null;
  lastSyncStatus: "connected" | "error" | "not_configured" | "syncing";
  lastSyncMessage: string | null;
  pendingPayments: number;
  failedPayments: number;
  pendingAdjustments: number;
  failedAdjustments: number;
}
