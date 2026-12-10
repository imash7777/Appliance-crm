// Call center types a phone number → returns the existing customer and their recent jobs
import { NextResponse, type NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { findCustomerByPhone } from "@/lib/jobs";
import { jobNo } from "@/lib/format";
import { splitAddress } from "@/lib/address-shared";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role === "TECHNICIAN") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const c = await findCustomerByPhone(req.nextUrl.searchParams.get("phone") ?? "");
  if (!c) return NextResponse.json({ customer: null });
  const jobs = await db.query.jobs.findMany({
    where: eq(t.jobs.customerId, c.id), orderBy: [desc(t.jobs.createdAt)], limit: 5,
    columns: { id: true, number: true, title: true, status: true, preferredDate: true },
  });
  return NextResponse.json({
    customer: {
      id: c.id, name: c.name, email: c.email, phone: c.phone,
      ...(c.city && c.state ? { street: splitAddress(c.address ?? "").street, city: c.city, state: c.state, zip: c.zip ?? "" } : splitAddress(c.address ?? "")),
    },
    jobs: jobs.map((j) => ({ ...j, label: jobNo(j.number) })),
  });
}
