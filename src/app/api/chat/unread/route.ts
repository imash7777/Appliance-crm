import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { unreadTotal } from "@/lib/chat";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ total: 0 }, { status: 401 });
  return NextResponse.json({ total: await unreadTotal(user) });
}
