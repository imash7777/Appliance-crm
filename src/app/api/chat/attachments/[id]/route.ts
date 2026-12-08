// Show a chat photo to people who can read that chat
import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { canRead, getRoom } from "@/lib/chat";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/chat/attachments/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Not logged in", { status: 401 });
  const { id } = await ctx.params;
  const att = await db.query.chatAttachments.findFirst({ where: eq(t.chatAttachments.id, id) });
  const room = att ? await getRoom(att.roomId) : null;
  if (!att || !room || !canRead(user, room)) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(att.data), {
    headers: { "Content-Type": att.mimeType, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
