// Scheduled jobs: who can see/change what, time windows, phone + address helpers.
import "server-only";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import type { JobStatus } from "@/db/schema";
import type { CurrentUser } from "./auth";

export { TIME_WINDOWS, TECH_STATUSES, OPEN_STATUSES } from "./jobs-shared";

/** Technicians only ever see jobs assigned to them */
export function jobScope(user: CurrentUser): SQL | undefined {
  return user.role === "TECHNICIAN" ? eq(t.jobs.technicianId, user.id) : undefined;
}

export async function getJobFor(user: CurrentUser, id: string) {
  const job = await db.query.jobs.findFirst({
    where: and(eq(t.jobs.id, id), jobScope(user)),
    with: {
      customer: true,
      technician: { columns: { id: true, name: true, phone: true } },
      createdBy: { columns: { name: true } },
      lineItems: { orderBy: (li, { asc }) => [asc(li.createdAt)] },
      statusHistory: { orderBy: (h, { desc }) => [desc(h.createdAt)], with: { changedBy: { columns: { name: true } } } },
      reports: { columns: { id: true, amountCents: true, paymentMethod: true, reviewLeft: true } },
    },
  });
  return job ?? null;
}

export const digitsOnly = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

export function formatPhone(s: string) {
  const d = digitsOnly(s);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s.trim();
}

export async function findCustomerByPhone(phone: string) {
  const d = digitsOnly(phone);
  if (d.length < 10) return null;
  return (await db.query.customers.findFirst({
    where: sql`right(regexp_replace(${t.customers.phone}, '\\D', '', 'g'), 10) = ${d}`,
  })) ?? null;
}

/** Turns an address into map coordinates (OpenStreetMap). Returns null if not found. */
export async function geocode(address: string): Promise<{ lat: number; lng: number } | null> {
  if (!address.trim()) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(address)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "IronCrestCRM/1.0 (+https://ironscrest.com)", "Accept-Language": "en" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const [hit] = (await res.json()) as { lat: string; lon: string }[];
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  } catch {
    return null;
  }
}

export async function recalcTotals(jobId: string) {
  const [row] = await db
    .select({ sub: sql<number>`coalesce(sum(${t.jobLineItems.quantity} * ${t.jobLineItems.unitPriceCents}), 0)::int` })
    .from(t.jobLineItems)
    .where(eq(t.jobLineItems.jobId, jobId));
  await db.update(t.jobs).set({ subtotalCents: row.sub, taxCents: 0, totalCents: row.sub }).where(eq(t.jobs.id, jobId));
}

export async function logStatus(jobId: string, from: JobStatus | null, to: JobStatus, userId: string, note?: string) {
  await db.insert(t.jobStatusHistory).values({ jobId, fromStatus: from, toStatus: to, changedById: userId, note });
}
