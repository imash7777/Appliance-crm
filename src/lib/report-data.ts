// Queries for technician reports. Every function takes the current user and scopes technicians to their own data.
import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import type { CurrentUser } from "./auth";

export type ReportFilter = { from: string; to: string; technicianId?: string };

function where(user: CurrentUser, f: ReportFilter): SQL {
  const parts: SQL[] = [gte(t.jobReports.workDate, f.from), lte(t.jobReports.workDate, f.to)];
  if (user.role === "TECHNICIAN") parts.push(eq(t.jobReports.technicianId, user.id));
  else if (f.technicianId) parts.push(eq(t.jobReports.technicianId, f.technicianId));
  return and(...parts)!;
}

const partsTotal = db
  .select({ reportId: t.reportParts.reportId, cents: sql<number>`sum(${t.reportParts.costCents})::int`.as("cents") })
  .from(t.reportParts)
  .groupBy(t.reportParts.reportId)
  .as("pt");

export async function listReports(user: CurrentUser, f: ReportFilter, limit = 500) {
  const rows = await db.query.jobReports.findMany({
    where: where(user, f),
    orderBy: [desc(t.jobReports.workDate), desc(t.jobReports.createdAt)],
    limit,
    with: {
      technician: { columns: { id: true, name: true } },
      parts: { orderBy: [asc(t.reportParts.createdAt)] },
    },
  });
  return rows.map((r) => ({ ...r, partsCents: r.parts.reduce((s, p) => s + p.costCents, 0) }));
}

/** Totals per technician for the period */
export async function totalsByTechnician(user: CurrentUser, f: ReportFilter) {
  return db
    .select({
      technicianId: t.jobReports.technicianId,
      name: t.users.name,
      commissionBps: t.users.commissionBps,
      jobs: sql<number>`count(*)::int`,
      revenue: sql<number>`coalesce(sum(${t.jobReports.amountCents}),0)::int`,
      parts: sql<number>`coalesce(sum(${partsTotal.cents}),0)::int`,
      reviews: sql<number>`count(*) filter (where ${t.jobReports.reviewLeft})::int`,
      days: sql<number>`count(distinct ${t.jobReports.workDate})::int`,
    })
    .from(t.jobReports)
    .innerJoin(t.users, eq(t.jobReports.technicianId, t.users.id))
    .leftJoin(partsTotal, eq(partsTotal.reportId, t.jobReports.id))
    .where(where(user, f))
    .groupBy(t.jobReports.technicianId, t.users.name, t.users.commissionBps)
    .orderBy(desc(sql`sum(${t.jobReports.amountCents})`));
}

/** Job counts and revenue per day / week (Sun–Sat) / month */
export async function seriesBy(user: CurrentUser, f: ReportFilter, group: "day" | "week" | "month") {
  const bucket =
    group === "day" ? sql<string>`to_char(${t.jobReports.workDate}, 'YYYY-MM-DD')`
    : group === "week" ? sql<string>`to_char(${t.jobReports.workDate} - extract(dow from ${t.jobReports.workDate})::int, 'YYYY-MM-DD')`
    : sql<string>`to_char(date_trunc('month', ${t.jobReports.workDate}), 'YYYY-MM-DD')`;
  return db
    .select({
      bucket,
      technicianId: t.jobReports.technicianId,
      jobs: sql<number>`count(*)::int`,
      revenue: sql<number>`coalesce(sum(${t.jobReports.amountCents}),0)::int`,
    })
    .from(t.jobReports)
    .where(where(user, f))
    .groupBy(sql`1`, t.jobReports.technicianId);
}

/** Part spend by where it was bought */
export async function partsBySource(user: CurrentUser, f: ReportFilter) {
  return db
    .select({
      source: t.reportParts.source,
      count: sql<number>`count(*)::int`,
      cents: sql<number>`coalesce(sum(${t.reportParts.costCents}),0)::int`,
      withReceipt: sql<number>`count(${t.reportParts.receiptId})::int`,
    })
    .from(t.reportParts)
    .innerJoin(t.jobReports, eq(t.reportParts.reportId, t.jobReports.id))
    .where(where(user, f))
    .groupBy(t.reportParts.source)
    .orderBy(desc(sql`sum(${t.reportParts.costCents})`));
}

export async function technicianOptions() {
  return db
    .select({ id: t.users.id, name: t.users.name, status: t.users.status })
    .from(t.users)
    .where(inArray(t.users.role, ["TECHNICIAN", "ADMIN"]))
    .orderBy(asc(t.users.name));
}

export async function getReport(user: CurrentUser, id: string) {
  const r = await db.query.jobReports.findFirst({
    where: eq(t.jobReports.id, id),
    with: { parts: { orderBy: [asc(t.reportParts.createdAt)] }, technician: { columns: { name: true } } },
  });
  if (!r) return null;
  if (user.role === "TECHNICIAN" && r.technicianId !== user.id) return null;
  return r;
}

export async function receiptTypes(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await db.select({ id: t.receipts.id, mimeType: t.receipts.mimeType }).from(t.receipts).where(inArray(t.receipts.id, ids));
  return new Map(rows.map((r) => [r.id, r.mimeType]));
}

/** Jobs and money per technician per payment method (Cash, Card, Zelle, Check, Other, not set) */
export async function paymentsByTechnician(user: CurrentUser, f: ReportFilter) {
  return db
    .select({
      technicianId: t.jobReports.technicianId,
      name: t.users.name,
      method: t.jobReports.paymentMethod,
      jobs: sql<number>`count(*)::int`,
      cents: sql<number>`coalesce(sum(${t.jobReports.amountCents}),0)::int`,
    })
    .from(t.jobReports)
    .innerJoin(t.users, eq(t.jobReports.technicianId, t.users.id))
    .where(where(user, f))
    .groupBy(t.jobReports.technicianId, t.users.name, t.jobReports.paymentMethod);
}
