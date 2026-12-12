import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  getGoogleSheetsStatus,
  getSyncLogs,
  saveGoogleSheetsConfig,
  syncAllToGoogleSheets,
} from "@/lib/google-sheets";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "Forbidden: Admin access required." },
      { status: 403 }
    );
  }

  const status = getGoogleSheetsStatus();
  const logs = getSyncLogs(15);
  return NextResponse.json({ status, logs });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "Forbidden: Admin access required." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const action = String(body?.action ?? "sync_now");

    if (action === "save_config") {
      const spreadsheetId = String(body?.spreadsheetId ?? "").trim();
      const serviceAccountEmail = String(body?.serviceAccountEmail ?? "").trim();
      const privateKey = body?.privateKey ? String(body.privateKey) : undefined;
      const autoSync = body?.autoSync !== false;

      if (!spreadsheetId || !serviceAccountEmail) {
        return NextResponse.json(
          { error: "Spreadsheet ID and Service Account Email are required." },
          { status: 400 }
        );
      }

      saveGoogleSheetsConfig({
        spreadsheetId,
        serviceAccountEmail,
        privateKey,
        autoSync,
      });

      return NextResponse.json({
        ok: true,
        message: "Google Sheets configuration saved securely on the server.",
        status: getGoogleSheetsStatus(),
      });
    }

    if (action === "sync_now") {
      const result = await syncAllToGoogleSheets();
      return NextResponse.json(
        {
          ...result,
          status: getGoogleSheetsStatus(),
          logs: getSyncLogs(15),
        },
        { status: result.ok ? 200 : 400 }
      );
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    console.error("Google Sheets API error:", err);
    return NextResponse.json(
      { error: "Google Sheets operation failed." },
      { status: 500 }
    );
  }
}
