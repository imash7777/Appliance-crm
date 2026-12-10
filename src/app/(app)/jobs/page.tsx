import Link from "next/link";
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { CalendarDays, CheckCircle2, MapPin, Plus } from "lucide-react";
import { db, t } from "@/db";
import { jobStatusEnum, type JobStatus } from "@/db/schema";
import { requirePage } from "@/lib/auth";
import { jobScope } from "@/lib/jobs";
import { technicianOptions } from "@/lib/report-data";
import { fmtDate } from "@/lib/reports";
import { jobNo, money, STATUS_COLOR, STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Jobs" };

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const user = await requirePage("/jobs");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = str("q");
  const statusParam = str("status");
  const status = (jobStatusEnum.enumValues as readonly string[]).includes(statusParam) ? (statusParam as JobStatus) : null;
  const tech = user.role === "TECHNICIAN" ? "" : str("tech");
  const isOffice = user.role !== "TECHNICIAN";

  const base: (SQL | undefined)[] = [jobScope(user), tech ? eq(t.jobs.technicianId, tech) : undefined];
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
    const digits = q.replace(/\D/g, "");
    base.push(or(
      ilike(t.jobs.title, like), ilike(t.jobs.address, like), ilike(t.customers.name, like),
      digits.length >= 3 ? sql`regexp_replace(${t.customers.phone}, '\\D', '', 'g') like ${"%" + digits + "%"}` : undefined,
      /^\d+$/.test(q.replace(/^job-?/i, "")) ? eq(t.jobs.number, Number(q.replace(/^job-?/i, ""))) : undefined,
    ));
  }

  const [rows, counts, techs] = await Promise.all([
    db.select({
      id: t.jobs.id, number: t.jobs.number, title: t.jobs.title, status: t.jobs.status, preferredDate: t.jobs.preferredDate,
      timeWindow: t.jobs.timeWindow, confirmed: t.jobs.confirmed, totalCents: t.jobs.totalCents, address: t.jobs.address,
      customerName: t.customers.name, phone: t.customers.phone, techName: t.users.name,
    })
      .from(t.jobs)
      .innerJoin(t.customers, eq(t.jobs.customerId, t.customers.id))
      .leftJoin(t.users, eq(t.jobs.technicianId, t.users.id))
      .where(and(...base, status ? eq(t.jobs.status, status) : undefined))
      .orderBy(desc(t.jobs.preferredDate), asc(t.jobs.windowStart), desc(t.jobs.createdAt))
      .limit(300),
    db.select({ status: t.jobs.status, n: sql<number>`count(*)::int` })
      .from(t.jobs).innerJoin(t.customers, eq(t.jobs.customerId, t.customers.id))
      .where(and(...base)).groupBy(t.jobs.status),
    isOffice ? technicianOptions() : Promise.resolve([]),
  ]);
  const total = counts.reduce((s, c) => s + c.n, 0);
  const countOf = (s: JobStatus) => counts.find((c) => c.status === s)?.n ?? 0;
  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(tech ? { tech } : {}), ...(status ? { status } : {}), ...over });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/jobs?${p}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{isOffice ? "Jobs" : "My jobs"}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/map" className="btn bg-slate-700 hover:bg-slate-800"><MapPin size={16} /> Map</Link>
          <Link href="/schedule" className="btn bg-slate-700 hover:bg-slate-800"><CalendarDays size={16} /> Calendar</Link>
          {isOffice && <Link href="/jobs/new" className="btn"><Plus size={16} /> New job</Link>}
        </div>
      </div>
      {sp.deleted && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">Job deleted.</p>}

      <div className="flex gap-2 overflow-x-auto pb-1">
        <Link href={href({ status: "" })} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${!status ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 dark:border-slate-700"}`}>All {total}</Link>
        {jobStatusEnum.enumValues.map((s) => (
          <Link key={s} href={href({ status: s })}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${status === s ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 dark:border-slate-700"}`}>
            {STATUS_LABEL[s]} {countOf(s)}
          </Link>
        ))}
      </div>

      <form className="flex flex-wrap gap-2">
        {status && <input type="hidden" name="status" value={status} />}
        <input name="q" defaultValue={q} placeholder="Search name, phone, address, JOB-#" className="input max-w-sm flex-1" />
        {isOffice && (
          <select name="tech" defaultValue={tech} className="input w-auto">
            <option value="">All technicians</option>
            {techs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        )}
        <button className="btn">Search</button>
      </form>

      {rows.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">No jobs found.</div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="hidden text-left text-xs text-slate-500 md:table-header-group">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="px-4 py-2">Job</th><th className="px-4 py-2">Customer</th><th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Technician</th><th className="px-4 py-2">Appointment</th><th className="px-4 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="block border-b border-slate-100 p-3 last:border-0 md:table-row md:p-0 dark:border-slate-800">
                  <td className="block md:table-cell md:px-4 md:py-2.5">
                    <Link href={`/jobs/${r.id}`} className="font-medium text-brand-600 hover:underline dark:text-brand-500">{r.title}</Link>
                    <div className="text-xs text-slate-500">{jobNo(r.number)}</div>
                  </td>
                  <td className="block md:table-cell md:px-4 md:py-2.5">
                    <div>{r.customerName} <span className="text-slate-500">· {r.phone}</span></div>
                    <div className="max-w-xs truncate text-xs text-slate-500">{r.address}</div>
                  </td>
                  <td className="inline-block pr-2 pt-1 md:table-cell md:px-4 md:py-2.5">
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${STATUS_COLOR[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                  </td>
                  <td className="inline-block pt-1 text-slate-600 md:table-cell md:px-4 md:py-2.5 dark:text-slate-300">{r.techName ?? <span className="text-slate-400">Unassigned</span>}</td>
                  <td className="block pt-1 md:table-cell md:px-4 md:py-2.5">
                    {r.preferredDate ? fmtDate(r.preferredDate, { weekday: "short", month: "short", day: "numeric" }) : "—"}
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      {r.timeWindow}{r.confirmed && <CheckCircle2 size={12} className="text-green-600" aria-label="Confirmed" />}
                    </div>
                  </td>
                  <td className="block pt-1 font-medium tabular-nums md:table-cell md:px-4 md:py-2.5 md:text-right">{money(r.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
