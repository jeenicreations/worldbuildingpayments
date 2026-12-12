import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  ForbiddenError,
  getEmployeeDashboardState,
  submitDailyWork,
} from "@/lib/tracker";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const state = getEmployeeDashboardState(user);
    return NextResponse.json(state);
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
    const rawData = String(body?.rawData ?? "");
    const idempotencyKey = String(body?.idempotencyKey ?? "");

    const result = submitDailyWork(user, rawData, idempotencyKey);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result, {
      status: result.duplicatePrevented ? 200 : 201,
    });
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    console.error("Submit error:", err);
    return NextResponse.json(
      { error: "Unable to record submission." },
      { status: 500 }
    );
  }
}

export async function PATCH() {
  return NextResponse.json(
    { error: "Employees cannot edit previous submission records." },
    { status: 403 }
  );
}

export async function DELETE() {
  return NextResponse.json(
    { error: "Employees cannot delete previous submission records." },
    { status: 403 }
  );
}
