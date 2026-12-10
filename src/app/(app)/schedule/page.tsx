import Link from "next/link";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { db, t } from "@/db";
import { jobStatusEnum, type JobStatus } from "@/db/schema";
import { requirePage } from "@/lib/auth";
import { jobScope } from "@/lib/jobs";
import { STATUS_DOT } from "@/lib/jobs-shared";
import { technicianOptions } from "@/lib/report-data";
import { fmtDate, isDateStr, PAYMENT_LABEL, todayStr } from "@/lib/reports";
import { money, STATUS_COLOR, STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Work Schedule" };

const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (s: string) => new Date(s + "T00:00:00Z").getUTCDay();

export default async function SchedulePage({ searchParams }: PageProps<"/schedule">) {
  const user = await requirePage("/schedule");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const today = todayStr();
  const month = /^\d{4}-\d{2}$/.test(str("month")) ? str("month") : today.slice(0, 7);
  const day = isDateStr(str("day")) ? str("day") : today.startsWith(month) ? today : null;
  const isOffice = user.role !== "TECHNICIAN";
  const tech = isOffice ? str("tech") : "";
  const statusParam = str("status");
  const status = (jobStatusEnum.enumValues as readonly string[]).includes(statusParam) ? (statusParam as JobStatus) : null;

  // Calendar grid: Sunday before the 1st through Saturday after the last day
  const first = `${month}-01`;
  const gridStart = addDays(first, -dow(first));
  const nextMonth = (() => { const d = new Date(first + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 10); })();
  const last = addDays(nextMonth, -1);
  const gridEnd = addDays(last, 6 - dow(last));
  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);

  const [jobs, techs] = await Promise.all([
    db.select({
      id: t.jobs.id, title: t.jobs.title, status: t.jobs.status, date: t.jobs.preferredDate, timeWindow: t.jobs.timeWindow,
      totalCents: t.jobs.totalCents, paymentMethod: t.jobs.paymentMethod, customer: t.customers.name, techName: t.users.name,
    })
      .from(t.jobs)
      .innerJoin(t.customers, eq(t.jobs.customerId, t.customers.id))
      .leftJoin(t.users, eq(t.jobs.technicianId, t.users.id))
      .where(and(jobScope(user), gte(t.jobs.preferredDate, gridStart), lte(t.jobs.preferredDate, gridEnd),
        tech ? eq(t.jobs.technicianId, tech) : undefined, status ? eq(t.jobs.status, status) : undefined))
      .orderBy(asc(t.jobs.preferredDate), asc(t.jobs.windowStart)),
    isOffice ? technicianOptions() : Promise.resolve([]),
  ]);
  const byDay = new Map<string, typeof jobs>();
  for (const j of jobs) if (j.date) byDay.set(j.date, [...(byDay.get(j.date) ?? []), j]);

  const keep = { ...(tech ? { tech } : {}), ...(status ? { status } : {}) };
  const link = (over: Record<string, string>) => `/schedule?${new URLSearchParams({ month, ...keep, ...over })}`;
  const shiftMonth = (n: number) => { const d = new Date(first + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  const dayJobs = day ? byDay.get(day) ?? [] : [];
  const delivered = dayJobs.filter((j) => j.status === "COMPLETED").reduce((s, j) => s + j.totalCents, 0);
  const pending = dayJobs.filter((j) => !["COMPLETED", "CANCELLED", "REFUND"].includes(j.status)).reduce((s, j) => s + j.totalCents, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Work Schedule</h1>
          <p className="text-sm text-slate-500">Jobs by appointment date</p>
        </div>
        <form className="flex flex-wrap gap-2">
          <input type="hidden" name="month" value={month} />
          {isOffice && (
            <select name="tech" defaultValue={tech} className="input w-auto">
              <option value="">All technicians</option>
              {techs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          )}
          <select name="status" defaultValue={status ?? ""} className="input w-auto">
            <option value="">All statuses</option>
            {jobStatusEnum.enumValues.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <button className="btn">Filter</button>
        </form>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="card p-3 sm:p-4">
          <div className="mb-3 flex items-center gap-2">
            <Link href={link({ month: shiftMonth(-1) })} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800" aria-label="Previous month"><ChevronLeft size={18} /></Link>
            <Link href={link({ month: shiftMonth(1) })} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800" aria-label="Next month"><ChevronRight size={18} /></Link>
            <h2 className="flex-1 text-lg font-semibold">{fmtDate(first, { month: "long", year: "numeric" })}</h2>
            <Link href={`/schedule?${new URLSearchParams({ ...keep, month: today.slice(0, 7), day: today })}`} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Today</Link>
          </div>
          <div className="grid grid-cols-7 text-center text-xs font-medium text-slate-500">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 border-l border-t border-slate-200 dark:border-slate-800">
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const inMonth = d.startsWith(month);
              return (
                <Link key={d} href={link({ day: d })}
                  className={`min-h-16 border-b border-r border-slate-200 p-1 text-left sm:min-h-24 dark:border-slate-800 ${inMonth ? "" : "bg-slate-50 text-slate-400 dark:bg-slate-950"} ${d === day ? "ring-2 ring-inset ring-brand-500" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${d === today ? "bg-brand-600 font-semibold text-white" : ""}`}>{Number(d.slice(8))}</span>
                  <div className="mt-0.5 hidden space-y-0.5 sm:block">
                    {list.slice(0, 2).map((j) => (
                      <div key={j.id} className={`truncate rounded px-1 py-0.5 text-[11px] ${STATUS_COLOR[j.status]}`}>{j.title}</div>
                    ))}
                    {list.length > 2 && <div className="px-1 text-[11px] text-slate-500">+{list.length - 2} more</div>}
                  </div>
                  {list.length > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-0.5 sm:hidden">
                      {list.slice(0, 4).map((j) => <span key={j.id} className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_DOT[j.status] }} />)}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          {day && (
            <>
              {isOffice && (
                <div className="card text-sm">
                  <p className="mb-1 font-medium">Day earnings</p>
                  <p className="flex justify-between"><span className="text-slate-500">Completed</span><b className="tabular-nums text-green-700 dark:text-green-400">{money(delivered)}</b></p>
                  <p className="flex justify-between"><span className="text-slate-500">Pending</span><b className="tabular-nums text-amber-700 dark:text-amber-400">{money(pending)}</b></p>
                </div>
              )}
              <div className="card p-0">
                <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-slate-800">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">{fmtDate(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
                    <p className="font-semibold">{dayJobs.length} job{dayJobs.length === 1 ? "" : "s"}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {isOffice && <Link href={`/jobs/new?date=${day}`} className="rounded-lg p-1.5 text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="New job this day"><Plus size={18} /></Link>}
                    <Link href={link({})} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X size={18} /></Link>
                  </div>
                </div>
                {dayJobs.length === 0 ? <p className="p-4 text-sm text-slate-500">No jobs this day.</p> : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dayJobs.map((j) => (
                      <li key={j.id}>
                        <Link href={`/jobs/${j.id}`} className="block p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium">{j.title}</p>
                            <div className="shrink-0 text-right">
                              <p className="font-semibold tabular-nums">{money(j.totalCents)}</p>
                              {j.paymentMethod && <p className="text-xs text-slate-500">{PAYMENT_LABEL[j.paymentMethod]}</p>}
                            </div>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            <span className={`rounded-full px-2 py-0.5 ${STATUS_COLOR[j.status]}`}>{STATUS_LABEL[j.status]}</span>
                            <span className="text-slate-500">{j.timeWindow}</span>
                          </div>
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{j.customer}</p>
                          <p className="text-xs text-slate-500">👤 {j.techName ?? "Unassigned"}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
          {!day && <div className="card text-sm text-slate-500">Tap a day to see its jobs.</div>}
        </div>
      </div>
    </div>
  );
}
