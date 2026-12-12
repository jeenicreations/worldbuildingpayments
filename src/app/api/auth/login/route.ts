import { NextRequest, NextResponse } from "next/server";
import {
  authenticateUser,
  createSession,
  setSessionCookie,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email ?? "");
    const password = String(body?.password ?? "");
    const rememberMe = Boolean(body?.rememberMe);

    if (!email.trim() || !password) {
      return NextResponse.json(
        { error: "Email address and password are required." },
        { status: 400 }
      );
    }

    const result = authenticateUser(email, password);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 401 });
    }

    const userAgent = req.headers.get("user-agent");
    const { token, expiresAt } = await createSession(
      result.user.id,
      rememberMe,
      userAgent
    );
    await setSessionCookie(token, expiresAt, rememberMe);

    return NextResponse.json({
      user: {
        userId: result.user.id,
        email: result.user.email,
        name: result.user.name,
        role: result.user.role,
        employeeId: result.user.employee_id,
        employeeCode: result.user.employee_code,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
