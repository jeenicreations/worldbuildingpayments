import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { adminUpdateEmployee, ForbiddenError } from "@/lib/tracker";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const result = adminUpdateEmployee(user, id, {
      isActive: typeof body?.isActive === "boolean" ? body.isActive : undefined,
      password: typeof body?.password === "string" ? body.password : undefined,
      nickname: typeof body?.nickname === "string" ? body.nickname : undefined,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    console.error("Update employee error:", err);
    return NextResponse.json(
      { error: "Unable to update employee." },
      { status: 500 }
    );
  }
}
