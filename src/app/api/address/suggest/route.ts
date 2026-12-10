import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { suggestAddresses } from "@/lib/address";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role === "TECHNICIAN") return NextResponse.json({ suggestions: [] }, { status: 403 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 200);
  const session = (req.nextUrl.searchParams.get("session") ?? "").slice(0, 64);
  if (q.length < 3) return NextResponse.json({ suggestions: [] });
  try {
    return NextResponse.json({ suggestions: await suggestAddresses(q, session) });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
