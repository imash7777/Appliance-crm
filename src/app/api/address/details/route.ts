import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addressDetails } from "@/lib/address";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role === "TECHNICIAN") return NextResponse.json({ address: null }, { status: 403 });
  const p = req.nextUrl.searchParams;
  try {
    return NextResponse.json({ address: await addressDetails(p.get("id") ?? "", (p.get("session") ?? "").slice(0, 64)) });
  } catch {
    return NextResponse.json({ address: null });
  }
}
