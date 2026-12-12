import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  adminCreateEmployee,
  ForbiddenError,
  getAdminEmployeesOverview,
} from "@/lib/tracker";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    const yearParam = Number(req.nextUrl.searchParams.get("year")) || now.getFullYear();
    const monthParam = Number(req.nextUrl.searchParams.get("month")) || now.getMonth() + 1;
    const month = Math.min(12, Math.max(1, monthParam));

    const overview = getAdminEmployeesOverview(user, yearParam, month);
    return NextResponse.json(overview);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const result = adminCreateEmployee(user, {
      nickname: String(body?.nickname ?? ""),
      username: String(body?.username ?? ""),
      password: String(body?.password ?? ""),
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ employee: result.employee }, { status: 201 });
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    console.error("Add employee error:", err);
    return NextResponse.json(
      { error: "Unable to create employee." },
      { status: 500 }
    );
  }
}
