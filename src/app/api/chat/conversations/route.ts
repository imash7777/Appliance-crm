import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { myConversations } from "@/lib/chat";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const rows = await myConversations(user);
  return NextResponse.json({ conversations: rows.map((r) => ({ ...r, lastMessageAt: r.lastMessageAt?.toISOString() ?? null })) });
}
