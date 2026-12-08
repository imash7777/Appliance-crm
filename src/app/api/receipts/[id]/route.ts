// Show a receipt. Office staff see all; a technician sees only receipts they uploaded or on their own reports.
import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/receipts/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Not logged in", { status: 401 });
  const { id } = await ctx.params;

  const receipt = await db.query.receipts.findFirst({ where: eq(t.receipts.id, id) });
  if (!receipt) return new NextResponse("Not found", { status: 404 });

  if (user.role === "TECHNICIAN" && receipt.uploadedById !== user.id) {
    const [own] = await db
      .select({ id: t.reportParts.id })
      .from(t.reportParts)
      .innerJoin(t.jobReports, eq(t.reportParts.reportId, t.jobReports.id))
      .where(and(eq(t.reportParts.receiptId, id), eq(t.jobReports.technicianId, user.id)))
      .limit(1);
    if (!own) return new NextResponse("Not found", { status: 404 });
  }

  return new NextResponse(new Uint8Array(receipt.data), {
    headers: {
      "Content-Type": receipt.mimeType,
      "Cache-Control": "private, max-age=86400",
      "Content-Disposition": `inline; filename="receipt-${id.slice(0, 8)}.${receipt.mimeType === "application/pdf" ? "pdf" : "jpg"}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
