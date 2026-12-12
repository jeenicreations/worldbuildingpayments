import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { formatDateDisplay, formatINR } from "@/lib/format";
import { getLedgerRows } from "@/lib/queries";
import {
  buildReportData,
  generateCsvString,
  generateExcelBuffer,
  generatePdfBuffer,
  type ReportType,
} from "@/lib/reports";

const REPORT_TYPES: ReportType[] = [
  "daily",
  "weekly",
  "monthly",
  "employee",
  "client",
  "adjustments",
];

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const typeParam = sp.get("type") ?? "daily";
  const format = (sp.get("format") ?? "json").toLowerCase();
  const fromDate = sp.get("fromDate") || undefined;
  const toDate = sp.get("toDate") || undefined;

  // Ledger export for the Employee Payment Table
  if (typeParam === "ledger") {
    const requestedEmployeeId = sp.get("employeeId") || undefined;
    const scopedEmployeeId =
      user.role === "admin" ? requestedEmployeeId : user.employeeId || "__none__";
    const rows = getLedgerRows({
      employeeId: scopedEmployeeId,
      searchEmployee: user.role === "admin" ? sp.get("searchEmployee") ?? "" : "",
      searchClient: sp.get("searchClient") ?? "",
      date: sp.get("date") ?? "",
      month: sp.get("month") ?? "",
      sortBy: (sp.get("sortBy") ?? "date_desc") as
        | "date_desc"
        | "date_asc"
        | "amount_desc"
        | "amount_asc",
    });

    const columns = [
      "Date",
      "Ref ID",
      "Employee Name",
      "Client / Description",
      "Payment (INR)",
      "Plus (INR)",
      "Minus (INR)",
      "Net Total (INR)",
    ];

    const tableRows = rows.map((r) => [
      formatDateDisplay(r.date),
      r.referenceId,
      `${r.employeeName} (${r.employeeCode})`,
      r.clientName,
      r.paymentAmount.toFixed(2),
      r.plusAmount.toFixed(2),
      r.minusAmount.toFixed(2),
      r.netImpact.toFixed(2),
    ]);

    const totalPay = rows.reduce((s, r) => s + r.paymentAmount, 0);
    const totalPlus = rows.reduce((s, r) => s + r.plusAmount, 0);
    const totalMinus = rows.reduce((s, r) => s + r.minusAmount, 0);
    const totalNet = totalPay + totalPlus - totalMinus;

    if (format === "csv") {
      const csv = generateCsvString(columns, tableRows);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="wbs-payment-ledger.csv"',
        },
      });
    }

    if (format === "xlsx") {
      const buf = await generateExcelBuffer(
        "Employee Payment Ledger",
        `Exported on ${new Date().toLocaleDateString("en-IN")}`,
        columns,
        tableRows
      );
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="wbs-payment-ledger.xlsx"',
        },
      });
    }

    if (format === "pdf") {
      const buf = generatePdfBuffer(
        "Employee Payment Ledger",
        `Total Entries: ${rows.length}`,
        columns,
        tableRows,
        [
          { label: "Payments", value: formatINR(totalPay) },
          { label: "Plus", value: formatINR(totalPlus) },
          { label: "Minus", value: formatINR(totalMinus) },
          { label: "Net Total", value: formatINR(totalNet) },
        ]
      );
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="wbs-payment-ledger.pdf"',
        },
      });
    }

    return NextResponse.json({ columns, rows: tableRows });
  }

  if (user.role !== "admin") {
    // Allow employee only on their own scoped employeeId
    const scopedEmployeeId = user.employeeId || "__none__";
    if (!REPORT_TYPES.includes(typeParam as ReportType)) {
      return NextResponse.json({ error: "Invalid report type." }, { status: 400 });
    }
    const report = buildReportData(typeParam as ReportType, {
      fromDate,
      toDate,
      employeeId: scopedEmployeeId,
    });
    return await respondWithReportFormat(report, format);
  }

  if (!REPORT_TYPES.includes(typeParam as ReportType)) {
    return NextResponse.json({ error: "Invalid report type." }, { status: 400 });
  }

  const employeeId = sp.get("employeeId") || undefined;
  const report = buildReportData(typeParam as ReportType, {
    fromDate,
    toDate,
    employeeId,
  });

  return await respondWithReportFormat(report, format);
}

async function respondWithReportFormat(
  report: ReturnType<typeof buildReportData>,
  format: string
) {
  const slug = `wbs-${report.type}-report`;

  if (format === "csv") {
    const csv = generateCsvString(report.columns, report.rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}.csv"`,
      },
    });
  }

  if (format === "xlsx") {
    const buf = await generateExcelBuffer(
      report.title,
      report.subtitle,
      report.columns,
      report.rows
    );
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${slug}.xlsx"`,
      },
    });
  }

  if (format === "pdf") {
    const buf = generatePdfBuffer(
      report.title,
      report.subtitle,
      report.columns,
      report.rows,
      report.totalsSummary
    );
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${slug}.pdf"`,
      },
    });
  }

  return NextResponse.json({ report });
}
