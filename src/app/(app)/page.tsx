import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import { jobStatusEnum } from "@/db/schema";
import { requirePage } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/permissions";
import { jobNo, money, STATUS_COLOR, STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requirePage("/");
  // Technicians only ever see their own jobs (spec section 6)
  const scope: SQL | undefined = user.role === "TECHNICIAN" ? eq(t.jobs.technicianId, user.id) : undefined;

  const [totals] = await db
    .select({
      jobs: sql<number>`count(*)::int`,
      revenue: sql<number>`coalesce(sum(${t.jobs.totalCents}) filter (where ${t.jobs.status} = 'COMPLETED'), 0)::int`,
      pending: sql<number>`coalesce(sum(${t.jobs.totalCents}) filter (where ${t.jobs.status} not in ('COMPLETED','REFUND','CANCELLED')), 0)::int`,
      deposits: sql<number>`coalesce(sum(${t.jobs.depositCents}), 0)::int`,
      reviews: sql<number>`count(*) filter (where ${t.jobs.customerLeftReview})::int`,
    })
    .from(t.jobs)
    .where(scope);

  const [parts] = await db
    .select({ cost: sql<number>`coalesce(sum(${t.jobLineItems.quantity} * coalesce(${t.jobLineItems.unitCostCents}, 0)), 0)::int` })
    .from(t.jobLineItems)
    .innerJoin(t.jobs, eq(t.jobLineItems.jobId, t.jobs.id))
    .where(and(eq(t.jobLineItems.kind, "PART"), scope));

  const byStatus = await db
    .select({ status: t.jobs.status, n: sql<number>`count(*)::int` })
    .from(t.jobs).where(scope).groupBy(t.jobs.status);
  const countOf = (s: string) => byStatus.find((b) => b.status === s)?.n ?? 0;

  const [{ techs }] = await db
    .select({ techs: sql<number>`count(*)::int` })
    .from(t.users).where(and(eq(t.users.role, "TECHNICIAN"), eq(t.users.status, "ACTIVE")));

  const recent = await db.query.jobs.findMany({
    where: scope,
    orderBy: [desc(t.jobs.createdAt)],
    limit: 8,
    with: { customer: { columns: { name: true } }, technician: { columns: { name: true } } },
  });

  const kpis = [
    { label: user.role === "TECHNICIAN" ? "My jobs" : "Total jobs", value: String(totals.jobs) },
    { label: "Revenue (completed)", value: money(totals.revenue) },
    { label: "Pending", value: money(totals.pending) },
    { label: "Deposits collected", value: money(totals.deposits) },
    { label: "Parts cost", value: money(parts.cost) },
    { label: "Google reviews", value: String(totals.reviews) },
    ...(user.role !== "TECHNICIAN" ? [{ label: "Active technicians", value: String(techs) }] : []),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome, {user.name.split(" ")[0]}</h1>
        <p className="text-sm text-slate-500">Signed in as {ROLE_LABEL[user.role]}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card">
            <p className="text-xs text-slate-500">{k.label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">Jobs by status</h2>
        <div className="flex flex-wrap gap-2">
          {jobStatusEnum.enumValues.map((s) => (
            <span key={s} className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_COLOR[s]}`}>
              {STATUS_LABEL[s]} · {countOf(s)}
            </span>
          ))}
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <h2 className="p-4 pb-2 font-semibold">{user.role === "TECHNICIAN" ? "My latest jobs" : "Latest jobs"}</h2>
        {recent.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">No jobs yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="px-4 py-2">Job</th><th className="px-4 py-2">Customer</th>
                <th className="px-4 py-2">Technician</th><th className="px-4 py-2">Status</th>
                <th className="px-4 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((j) => (
                <tr key={j.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-2"><div className="font-medium">{j.title}</div><div className="text-xs text-slate-500">{jobNo(j.number)}</div></td>
                  <td className="px-4 py-2">{j.customer.name}</td>
                  <td className="px-4 py-2">{j.technician?.name ?? <span className="text-slate-400">Unassigned</span>}</td>
                  <td className="px-4 py-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${STATUS_COLOR[j.status]}`}>{STATUS_LABEL[j.status]}</span></td>
                  <td className="px-4 py-2 text-right tabular-nums">{money(j.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
