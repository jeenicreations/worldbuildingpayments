import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { getDb } from "./db";
import { formatDateDisplay, formatINR } from "./format";

export type ReportType =
  | "daily"
  | "weekly"
  | "monthly"
  | "employee"
  | "client"
  | "adjustments";

export interface ReportTable {
  type: ReportType;
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  totalsSummary: Array<{ label: string; value: string }>;
}

function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function buildReportData(
  type: ReportType,
  filters?: { fromDate?: string; toDate?: string; employeeId?: string }
): ReportTable {
  const db = getDb();
  const payConds: string[] = [];
  const payParams: string[] = [];
  const adjConds: string[] = ["a.status = 'approved'"];
  const adjParams: string[] = [];

  if (filters?.employeeId) {
    payConds.push("p.employee_id = ?");
    payParams.push(filters.employeeId);
    adjConds.push("a.employee_id = ?");
    adjParams.push(filters.employeeId);
  }
  if (filters?.fromDate) {
    payConds.push("p.payment_date >= ?");
    payParams.push(filters.fromDate);
    adjConds.push("a.adjustment_date >= ?");
    adjParams.push(filters.fromDate);
  }
  if (filters?.toDate) {
    payConds.push("p.payment_date <= ?");
    payParams.push(filters.toDate);
    adjConds.push("a.adjustment_date <= ?");
    adjParams.push(filters.toDate);
  }

  const payWhere = payConds.length ? `WHERE ${payConds.join(" AND ")}` : "";
  const adjWhere = `WHERE ${adjConds.join(" AND ")}`;

  const payments = db
    .prepare(
      `SELECT p.transaction_id, p.payment_date, p.client_name, p.amount, p.payment_type,
              p.employee_id, e.employee_code, e.name AS employee_name
       FROM payments p
       JOIN employees e ON e.id = p.employee_id
       ${payWhere}
       ORDER BY p.payment_date DESC`
    )
    .all(...payParams) as Array<{
    transaction_id: string;
    payment_date: string;
    client_name: string;
    amount: number;
    payment_type: string;
    employee_id: string;
    employee_code: string;
    employee_name: string;
  }>;

  const approvedAdjustments = db
    .prepare(
      `SELECT a.adjustment_id, a.adjustment_date, a.type, a.amount, a.reason, a.status,
              a.created_by_name, a.approved_by_name, a.employee_id, e.employee_code, e.name AS employee_name
       FROM adjustments a
       JOIN employees e ON e.id = a.employee_id
       ${adjWhere}
       ORDER BY a.adjustment_date DESC`
    )
    .all(...adjParams) as Array<{
    adjustment_id: string;
    adjustment_date: string;
    type: "plus" | "minus";
    amount: number;
    reason: string;
    status: string;
    created_by_name: string;
    approved_by_name: string | null;
    employee_id: string;
    employee_code: string;
    employee_name: string;
  }>;

  const periodLabel =
    filters?.fromDate || filters?.toDate
      ? `Period: ${filters.fromDate || "Start"} to ${filters.toDate || "Present"}`
      : "All Recorded Dates";

  if (type === "daily" || type === "weekly" || type === "monthly") {
    const grouped = new Map<
      string,
      { key: string; payments: number; plus: number; minus: number; txCount: number }
    >();

    const keyFn = (dateStr: string) => {
      if (type === "daily") return dateStr;
      if (type === "weekly") return getIsoWeekKey(dateStr);
      return dateStr.slice(0, 7);
    };

    for (const p of payments) {
      const k = keyFn(p.payment_date);
      const item = grouped.get(k) ?? { key: k, payments: 0, plus: 0, minus: 0, txCount: 0 };
      item.payments += p.amount;
      item.txCount += 1;
      grouped.set(k, item);
    }

    for (const a of approvedAdjustments) {
      const k = keyFn(a.adjustment_date);
      const item = grouped.get(k) ?? { key: k, payments: 0, plus: 0, minus: 0, txCount: 0 };
      if (a.type === "plus") item.plus += a.amount;
      else item.minus += a.amount;
      item.txCount += 1;
      grouped.set(k, item);
    }

    const sorted = Array.from(grouped.values()).sort((a, b) =>
      b.key.localeCompare(a.key)
    );
    const totalPay = sorted.reduce((s, r) => s + r.payments, 0);
    const totalPlus = sorted.reduce((s, r) => s + r.plus, 0);
    const totalMinus = sorted.reduce((s, r) => s + r.minus, 0);
    const netTotal = totalPay + totalPlus - totalMinus;

    const titleMap = {
      daily: "Daily Collection Report",
      weekly: "Weekly Collection Report",
      monthly: "Monthly Collection Report",
    };

    const colHeader =
      type === "daily" ? "Date" : type === "weekly" ? "ISO Week" : "Month";

    return {
      type,
      title: titleMap[type],
      subtitle: periodLabel,
      columns: [
        colHeader,
        "Transactions",
        "Client Payments (INR)",
        "Plus Adjustments (INR)",
        "Minus Adjustments (INR)",
        "Net Total (INR)",
      ],
      rows: sorted.map((r) => [
        type === "daily" ? formatDateDisplay(r.key) : r.key,
        r.txCount,
        r.payments.toFixed(2),
        r.plus.toFixed(2),
        r.minus.toFixed(2),
        (r.payments + r.plus - r.minus).toFixed(2),
      ]),
      totalsSummary: [
        { label: "Client Payments", value: formatINR(totalPay) },
        { label: "Plus Adjustments", value: formatINR(totalPlus) },
        { label: "Minus Adjustments", value: formatINR(totalMinus) },
        { label: "Net Collections", value: formatINR(netTotal) },
      ],
    };
  }

  if (type === "employee") {
    const grouped = new Map<
      string,
      {
        code: string;
        name: string;
        payments: number;
        plus: number;
        minus: number;
        txCount: number;
      }
    >();

    for (const p of payments) {
      const item = grouped.get(p.employee_id) ?? {
        code: p.employee_code,
        name: p.employee_name,
        payments: 0,
        plus: 0,
        minus: 0,
        txCount: 0,
      };
      item.payments += p.amount;
      item.txCount += 1;
      grouped.set(p.employee_id, item);
    }

    for (const a of approvedAdjustments) {
      const item = grouped.get(a.employee_id) ?? {
        code: a.employee_code,
        name: a.employee_name,
        payments: 0,
        plus: 0,
        minus: 0,
        txCount: 0,
      };
      if (a.type === "plus") item.plus += a.amount;
      else item.minus += a.amount;
      item.txCount += 1;
      grouped.set(a.employee_id, item);
    }

    const sorted = Array.from(grouped.values()).sort(
      (a, b) => b.payments + b.plus - b.minus - (a.payments + a.plus - a.minus)
    );
    const totalPay = sorted.reduce((s, r) => s + r.payments, 0);
    const totalPlus = sorted.reduce((s, r) => s + r.plus, 0);
    const totalMinus = sorted.reduce((s, r) => s + r.minus, 0);

    return {
      type,
      title: "Employee-wise Collection Report",
      subtitle: periodLabel,
      columns: [
        "Employee ID",
        "Employee Name",
        "Transactions",
        "Client Payments (INR)",
        "Plus (INR)",
        "Minus (INR)",
        "Net Total (INR)",
      ],
      rows: sorted.map((r) => [
        r.code,
        r.name,
        r.txCount,
        r.payments.toFixed(2),
        r.plus.toFixed(2),
        r.minus.toFixed(2),
        (r.payments + r.plus - r.minus).toFixed(2),
      ]),
      totalsSummary: [
        { label: "Employees Included", value: String(sorted.length) },
        { label: "Client Payments", value: formatINR(totalPay) },
        { label: "Net Adjustments", value: formatINR(totalPlus - totalMinus) },
        { label: "Net Total", value: formatINR(totalPay + totalPlus - totalMinus) },
      ],
    };
  }

  if (type === "client") {
    const grouped = new Map<
      string,
      { clientName: string; count: number; total: number; lastDate: string }
    >();
    for (const p of payments) {
      const key = p.client_name.trim();
      const item = grouped.get(key) ?? {
        clientName: key,
        count: 0,
        total: 0,
        lastDate: p.payment_date,
      };
      item.count += 1;
      item.total += p.amount;
      if (p.payment_date > item.lastDate) item.lastDate = p.payment_date;
      grouped.set(key, item);
    }

    const sorted = Array.from(grouped.values()).sort((a, b) => b.total - a.total);
    const grandTotal = sorted.reduce((s, r) => s + r.total, 0);

    return {
      type,
      title: "Client-wise Collection Report",
      subtitle: periodLabel,
      columns: ["Client / Company Name", "Payments Count", "Last Payment Date", "Total Collected (INR)"],
      rows: sorted.map((r) => [
        r.clientName,
        r.count,
        formatDateDisplay(r.lastDate),
        r.total.toFixed(2),
      ]),
      totalsSummary: [
        { label: "Clients", value: String(sorted.length) },
        { label: "Transactions", value: String(payments.length) },
        { label: "Total Collected", value: formatINR(grandTotal) },
      ],
    };
  }

  // Plus/Minus Adjustment Report (includes all statuses for full audit trail)
  const allAdjConds: string[] = [];
  const allAdjParams: string[] = [];
  if (filters?.employeeId) {
    allAdjConds.push("a.employee_id = ?");
    allAdjParams.push(filters.employeeId);
  }
  if (filters?.fromDate) {
    allAdjConds.push("a.adjustment_date >= ?");
    allAdjParams.push(filters.fromDate);
  }
  if (filters?.toDate) {
    allAdjConds.push("a.adjustment_date <= ?");
    allAdjParams.push(filters.toDate);
  }
  const allAdjWhere = allAdjConds.length ? `WHERE ${allAdjConds.join(" AND ")}` : "";

  const allAdjustments = db
    .prepare(
      `SELECT a.adjustment_id, a.adjustment_date, a.type, a.amount, a.reason, a.status,
              a.created_by_name, a.approved_by_name, e.employee_code, e.name AS employee_name
       FROM adjustments a
       JOIN employees e ON e.id = a.employee_id
       ${allAdjWhere}
       ORDER BY a.adjustment_date DESC, a.created_at DESC`
    )
    .all(...allAdjParams) as Array<{
    adjustment_id: string;
    adjustment_date: string;
    type: "plus" | "minus";
    amount: number;
    reason: string;
    status: string;
    created_by_name: string;
    approved_by_name: string | null;
    employee_code: string;
    employee_name: string;
  }>;

  const approvedPlus = allAdjustments
    .filter((a) => a.status === "approved" && a.type === "plus")
    .reduce((s, a) => s + a.amount, 0);
  const approvedMinus = allAdjustments
    .filter((a) => a.status === "approved" && a.type === "minus")
    .reduce((s, a) => s + a.amount, 0);

  return {
    type: "adjustments",
    title: "Plus / Minus Adjustment Report",
    subtitle: periodLabel,
    columns: [
      "Adjustment ID",
      "Date",
      "Employee",
      "Type",
      "Amount (INR)",
      "Reason",
      "Status",
      "Created By",
      "Approved By",
    ],
    rows: allAdjustments.map((a) => [
      a.adjustment_id,
      formatDateDisplay(a.adjustment_date),
      `${a.employee_name} (${a.employee_code})`,
      a.type === "plus" ? "PLUS (+)" : "MINUS (-)",
      a.amount.toFixed(2),
      a.reason,
      a.status.toUpperCase(),
      a.created_by_name,
      a.approved_by_name || "—",
    ]),
    totalsSummary: [
      { label: "Total Records", value: String(allAdjustments.length) },
      { label: "Approved Plus (+)", value: formatINR(approvedPlus) },
      { label: "Approved Minus (-)", value: formatINR(approvedMinus) },
      { label: "Net Adjustment", value: formatINR(approvedPlus - approvedMinus) },
    ],
  };
}

export async function generateExcelBuffer(
  title: string,
  subtitle: string,
  columns: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "WORLD BUILDING STAFF";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Report");
  sheet.addRow(["WORLD BUILDING STAFF — Employee Payment Management System"]);
  sheet.addRow([title, subtitle]);
  sheet.addRow([]);

  const titleRow = sheet.getRow(1);
  titleRow.font = { bold: true, size: 14, color: { argb: "FFE91E63" } };

  const subRow = sheet.getRow(2);
  subRow.font = { italic: true, size: 10, color: { argb: "FF4B5563" } };

  const headerRow = sheet.addRow(columns);
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE91E63" },
    };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  for (const row of rows) {
    sheet.addRow(row);
  }

  sheet.columns.forEach((column) => {
    let maxLen = 14;
    column.eachCell?.({ includeEmpty: true }, (cell) => {
      const len = String(cell.value ?? "").length;
      if (len > maxLen) maxLen = Math.min(len + 4, 42);
    });
    column.width = maxLen;
  });

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}

export function generateCsvString(
  columns: string[],
  rows: Array<Array<string | number>>
): string {
  const escape = (val: string | number) => {
    const s = String(val ?? "");
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [columns.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join(
    "\r\n"
  );
}

export function generatePdfBuffer(
  title: string,
  subtitle: string,
  columns: string[],
  rows: Array<Array<string | number>>,
  totalsSummary?: Array<{ label: string; value: string }>
): Buffer {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  // Pink header banner
  doc.setFillColor(233, 30, 99);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 58, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("WORLD BUILDING STAFF", 36, 28);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("Employee Payment Management System", 36, 44);

  doc.setTextColor(45, 45, 52);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(title, 36, 86);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 100, 110);
  doc.text(`${subtitle}   |   Generated: ${new Date().toLocaleString("en-IN")}`, 36, 102);

  let startY = 118;
  if (totalsSummary && totalsSummary.length > 0) {
    const summaryText = totalsSummary
      .map((item) => `${item.label}: ${item.value.replace("₹", "INR ")}`)
      .join("   •   ");
    doc.setFillColor(255, 245, 248);
    doc.roundedRect(36, 112, doc.internal.pageSize.getWidth() - 72, 26, 4, 4, "F");
    doc.setTextColor(233, 30, 99);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(summaryText, 46, 129);
    startY = 150;
  }

  autoTable(doc, {
    startY,
    head: [columns],
    body: rows.map((r) => r.map((cell) => String(cell ?? ""))),
    theme: "grid",
    headStyles: {
      fillColor: [233, 30, 99],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 9,
    },
    bodyStyles: {
      textColor: [55, 65, 81],
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [255, 245, 248],
    },
    margin: { left: 36, right: 36 },
  });

  return Buffer.from(doc.output("arraybuffer"));
}
