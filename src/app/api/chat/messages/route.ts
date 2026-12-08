// GET: messages in a room (newer than ?after=, or the latest 200). POST: send a message.
import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { canPost, canRead, getRoom, loadMessages, markRead, sendMessage } from "@/lib/chat";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const room = await getRoom(p.get("room") ?? "");
  if (!room || !canRead(user, room)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const after = p.get("after") ? new Date(p.get("after")!) : undefined;
  const before = p.get("before") ? new Date(p.get("before")!) : undefined;
  const messages = await loadMessages(room.id, {
    after: after && !isNaN(+after) ? after : undefined,
    before: before && !isNaN(+before) ? before : undefined,
  });
  if (messages.length || !after) await markRead(user, room);
  return NextResponse.json({ messages });
}

const sendSchema = z.object({
  room: z.string().min(1).max(64),
  body: z.string().max(4000).default(""),
  attachmentId: z.string().max(64).nullish(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const parsed = sendSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad message" }, { status: 400 });
  const body = parsed.data.body.trim();
  const room = await getRoom(parsed.data.room);
  if (!room || !canPost(user, room)) return NextResponse.json({ error: "You can't post in this chat" }, { status: 403 });

  let attachmentId: string | null = null;
  if (parsed.data.attachmentId) {
    const att = await db.query.chatAttachments.findFirst({
      where: and(eq(t.chatAttachments.id, parsed.data.attachmentId), eq(t.chatAttachments.uploadedById, user.id), eq(t.chatAttachments.roomId, room.id)),
    });
    if (att) attachmentId = att.id;
  }
  if (!body && !attachmentId) return NextResponse.json({ error: "Empty message" }, { status: 400 });
  const message = await sendMessage(user, room, body, attachmentId);
  return NextResponse.json({ message });
}
