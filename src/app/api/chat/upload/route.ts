// Upload a photo to send in a chat room
import { NextResponse, type NextRequest } from "next/server";
import { db, t } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { canPost, getRoom } from "@/lib/chat";

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const room = await getRoom(String(form?.get("room") ?? ""));
  if (!room || !canPost(user, room)) return NextResponse.json({ error: "You can't post in this chat" }, { status: 403 });
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "Send a photo (JPG or PNG)" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Photo is too big (max 4 MB)" }, { status: 400 });
  const data = Buffer.from(await file.arrayBuffer());
  const [row] = await db.insert(t.chatAttachments).values({
    roomId: room.id, uploadedById: user.id, mimeType: file.type, sizeBytes: data.length, data,
  }).returning({ id: t.chatAttachments.id });
  return NextResponse.json({ id: row.id });
}
