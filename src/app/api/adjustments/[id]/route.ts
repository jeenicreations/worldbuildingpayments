import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { syncSingleAdjustmentToSheets } from "@/lib/google-sheets";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "Forbidden: Only admins can approve or reject adjustments." },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const action = body?.action === "approve" || body?.action === "reject" ? body.action : null;
    const reviewNote = String(body?.reviewNote ?? "").trim();

    if (!action) {
      return NextResponse.json(
        { error: "Invalid action. Expected 'approve' or 'reject'." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT id, status FROM adjustments WHERE id = ?")
      .get(id) as { id: string; status: string } | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Adjustment not found." }, { status: 404 });
    }
    if (existing.status !== "pending") {
      return NextResponse.json(
        {
          error:
            "This adjustment has already been reviewed and cannot be overwritten.",
        },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const nextStatus = action === "approve" ? "approved" : "rejected";
    const syncStatus = action === "approve" ? "pending" : "skipped";

    db.prepare(
      `UPDATE adjustments
       SET status = ?, approved_by_user_id = ?, approved_by_name = ?,
           approved_at = ?, review_note = ?, sheets_sync_status = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      user.userId,
      user.name,
      now,
      reviewNote || (action === "approve" ? "Approved by admin" : "Rejected by admin"),
      syncStatus,
      id
    );

    if (action === "approve") {
      await syncSingleAdjustmentToSheets(id);
    }

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    console.error("Review adjustment error:", err);
    return NextResponse.json(
      { error: "Unable to review adjustment." },
      { status: 500 }
    );
  }
}
