import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  ForbiddenError,
  getAdminAllEmployeesMonthlyReport,
  getAdminMonthlyEmployeeReport,
} from "@/lib/tracker";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    const year = Number(req.nextUrl.searchParams.get("year")) || now.getFullYear();
    const monthParam = Number(req.nextUrl.searchParams.get("month")) || now.getMonth() + 1;
    const month = Math.min(12, Math.max(1, monthParam));
    const employeeId = req.nextUrl.searchParams.get("employeeId") || "";

    if (employeeId) {
      const report = getAdminMonthlyEmployeeReport(user, employeeId, year, month);
      if (!report) {
        return NextResponse.json({ error: "Employee not found." }, { status: 404 });
      }
      return NextResponse.json({ mode: "single", report });
    }

    const report = getAdminAllEmployeesMonthlyReport(user, year, month);
    return NextResponse.json({ mode: "all", report });
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
