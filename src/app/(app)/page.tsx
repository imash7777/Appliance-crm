import Link from "next/link";
import { Plus, Star, Trophy } from "lucide-react";
import { requirePage, type CurrentUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/permissions";
import { listReports, partsBySource, paymentsByTechnician, seriesBy, technicianOptions, totalsByTechnician } from "@/lib/report-data";
import { buckets, DEFAULT_REVIEW_BONUS_CENTS, fmtDate, PAYMENT_LABEL, PAYMENT_METHODS, resolvePeriod, todayStr } from "@/lib/reports";
import { getSetting } from "@/lib/settings";
import { money } from "@/lib/format";
import { PeriodFilter } from "@/components/period-filter";
import { BarChart } from "@/components/bar-chart";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const user = await requirePage("/");
  const bonus = await getSetting<number>("reports.reviewBonusCents", DEFAULT_REVIEW_BONUS_CENTS);
  if (user.role === "TECHNICIAN") return <TechnicianHome user={user} bonus={bonus} />;

  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const period = resolvePeriod(str("period"), str("from"), str("to"));
  const technicianId = str("tech") || undefined;
  const f = { from: period.from, to: period.to, technicianId };
  const days = (Date.parse(period.to) - Date.parse(period.from)) / 86400000 + 1;
  const autoGroup = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  const group = (["day", "week", "month"].includes(str("group") ?? "") ? str("group") : autoGroup) as "day" | "week" | "month";

  const week = resolvePeriod("week"), month = resolvePeriod("month");
  const [techs, rows, series, sources, latest, payments, weekRows, monthRows] = await Promise.all([
    technicianOptions(),
    totalsByTechnician(user, f),
    seriesBy(user, f, group),
    partsBySource(user, f),
    listReports(user, f, 6),
    paymentsByTechnician(user, f),
    totalsByTechnician(user, { from: week.from, to: week.to }),
    totalsByTechnician(user, { from: month.from, to: month.to }),
  ]);

  // Payment methods: one row per technician, one column per method
  const methods = [...PAYMENT_METHODS, null] as const;
  const methodLabel = (m: (typeof methods)[number]) => (m ? PAYMENT_LABEL[m] : "Not set");
  const payTechs = [...new Map(payments.map((p) => [p.technicianId, p.name])).entries()];
  const cellOf = (techId: string | null, m: (typeof methods)[number]) => {
    const list = payments.filter((p) => (techId === null || p.technicianId === techId) && p.method === m);
    return { jobs: list.reduce((s, p) => s + p.jobs, 0), cents: list.reduce((s, p) => s + p.cents, 0) };
  };
  const usedMethods = methods.filter((m) => cellOf(null, m).jobs > 0);

  const sum = (k: "jobs" | "revenue" | "parts" | "reviews") => rows.reduce((s, r) => s + r[k], 0);
  const jobs = sum("jobs"), revenue = sum("revenue"), parts = sum("parts"), reviews = sum("reviews");

  const byBucket = new Map<string, number>();
  for (const s of series) byBucket.set(s.bucket, (byBucket.get(s.bucket) ?? 0) + s.jobs);
  const points = buckets(period.from, period.to, group).map((b) => {
    const n = byBucket.get(b) ?? 0;
    return {
      label: group === "month" ? fmtDate(b, { month: "short" }) : fmtDate(b, { month: "numeric", day: "numeric" }),
      sublabel: group === "week" ? `Week of ${fmtDate(b)}` : group === "month" ? fmtDate(b, { month: "long", year: "numeric" }) : fmtDate(b, { weekday: "short", month: "short", day: "numeric" }),
      value: n,
      display: `${n} job${n === 1 ? "" : "s"}`,
    };
  });
  const keep = { period: period.key, ...(period.key === "custom" ? { from: period.from, to: period.to } : {}), ...(technicianId ? { tech: technicianId } : {}) };
  const groupHref = (g: string) => `/?${new URLSearchParams({ ...keep, group: g })}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-slate-500">Signed in as {ROLE_LABEL[user.role]}</p>
        </div>
        <Link href="/reports/new" className="btn"><Plus size={16} /> Add report</Link>
      </div>

      <PeriodFilter basePath="/" period={period} technicianId={technicianId} technicians={techs} extra={str("group") ? { group } : {}} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Tile label="Jobs" value={String(jobs)} />
        <Tile label="Job total" value={money(revenue)} />
        <Tile label="Parts cost" value={money(parts)} />
        <Tile label="After parts" value={money(revenue - parts)} />
        <Tile label="Google reviews" value={String(reviews)} />
        <Tile label={`Review bonus (${money(bonus)} each)`} value={money(reviews * bonus)} />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Leaders title={`This week · ${fmtDate(week.from, { month: "short", day: "numeric" })} – ${fmtDate(week.to, { month: "short", day: "numeric" })}`} rows={weekRows} />
        <Leaders title={`This month · ${fmtDate(month.from, { month: "long" })}`} rows={monthRows} />
      </div>

      <div className="card overflow-x-auto p-0">
        <h2 className="p-4 pb-2 font-semibold">By technician</h2>
        {rows.length === 0 ? <p className="px-4 pb-4 text-sm text-slate-500">No reports in this period.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="px-4 py-2">Technician</th>
                <th className="px-4 py-2 text-right">Jobs</th>
                <th className="px-4 py-2 text-right">Job total</th>
                <th className="px-4 py-2 text-right">Parts</th>
                <th className="px-4 py-2 text-right">After parts</th>
                <th className="px-4 py-2 text-right">Avg / job</th>
                <th className="px-4 py-2 text-right">Jobs / day worked</th>
                <th className="px-4 py-2 text-right">Reviews</th>
                <th className="px-4 py-2 text-right">Review bonus</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((r) => (
                <tr key={r.technicianId} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-2 font-medium">
                    <Link href={`/reports?${new URLSearchParams({ ...keep, tech: r.technicianId })}`} className="hover:underline">{r.name}</Link>
                  </td>
                  <td className="px-4 py-2 text-right">{r.jobs}</td>
                  <td className="px-4 py-2 text-right">{money(r.revenue)}</td>
                  <td className="px-4 py-2 text-right">{money(r.parts)}</td>
                  <td className="px-4 py-2 text-right">{money(r.revenue - r.parts)}</td>
                  <td className="px-4 py-2 text-right">{money(Math.round(r.revenue / Math.max(1, r.jobs)))}</td>
                  <td className="px-4 py-2 text-right">{(r.jobs / Math.max(1, r.days)).toFixed(1)}</td>
                  <td className="px-4 py-2 text-right">{r.reviews} <span className="text-slate-400">/ {r.jobs}</span></td>
                  <td className="px-4 py-2 text-right font-semibold">{money(r.reviews * bonus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card overflow-x-auto p-0">
        <h2 className="p-4 pb-2 font-semibold">How customers paid</h2>
        {usedMethods.length === 0 ? <p className="px-4 pb-4 text-sm text-slate-500">No reports in this period.</p> : (
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="px-4 py-2">Technician</th>
                {usedMethods.map((m) => <th key={m ?? "none"} className="px-4 py-2 text-right">{methodLabel(m)}</th>)}
              </tr>
            </thead>
            <tbody>
              {payTechs.map(([id, name]) => (
                <tr key={id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="px-4 py-2 font-medium">{name}</td>
                  {usedMethods.map((m) => {
                    const c = cellOf(id, m);
                    return (
                      <td key={m ?? "none"} className="px-4 py-2 text-right">
                        {c.jobs ? <>{money(c.cents)} <span className="text-xs text-slate-400">×{c.jobs}</span></> : <span className="text-slate-300 dark:text-slate-700">—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot className="font-semibold">
              <tr>
                <td className="px-4 py-2">Total</td>
                {usedMethods.map((m) => {
                  const c = cellOf(null, m);
                  return <td key={m ?? "none"} className="px-4 py-2 text-right">{money(c.cents)} <span className="text-xs font-normal text-slate-400">×{c.jobs}</span></td>;
                })}
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Jobs per {group}</h2>
            <div className="flex gap-1 text-sm">
              {(["day", "week", "month"] as const).map((g) => (
                <Link key={g} href={groupHref(g)} className={`rounded-md px-2.5 py-1 ${g === group ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
                  {g === "day" ? "Daily" : g === "week" ? "Weekly" : "Monthly"}
                </Link>
              ))}
            </div>
          </div>
          <BarChart points={points} title={`Jobs per ${group}`} />
        </div>

        <div className="card">
          <h2 className="mb-2 font-semibold">Parts by store</h2>
          {sources.length === 0 ? <p className="text-sm text-slate-500">No parts in this period.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500"><tr><th className="py-1">Store</th><th className="py-1 text-right">Spent</th><th className="py-1 text-right">Receipts</th></tr></thead>
              <tbody className="tabular-nums">
                {sources.map((s) => (
                  <tr key={s.source} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5">{s.source} <span className="text-slate-400">×{s.count}</span></td>
                    <td className="py-1.5 text-right">{money(s.cents)}</td>
                    <td className={`py-1.5 text-right ${s.withReceipt < s.count ? "text-amber-700 dark:text-amber-400" : ""}`}>{s.withReceipt}/{s.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Latest reports</h2>
          <Link href={`/reports?${new URLSearchParams(keep)}`} className="text-sm text-brand-600 hover:underline">See all</Link>
        </div>
        {latest.length === 0 ? <p className="text-sm text-slate-500">Nothing yet.</p> : (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {latest.map((r) => (
              <li key={r.id}>
                <Link href={`/reports/${r.id}`} className="flex items-center justify-between gap-3 py-2 hover:underline">
                  <span className="min-w-0 truncate">
                    <span className="text-slate-500">{fmtDate(r.workDate, { month: "numeric", day: "numeric" })}</span> · {r.technician.name} · Job {r.jobNumber} · {[r.appliance, r.problem].filter(Boolean).join(" – ")}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    {r.paymentMethod && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{PAYMENT_LABEL[r.paymentMethod]}</span>}
                    {money(r.amountCents)}
                    {r.reviewLeft && <Star size={14} className="text-green-600" fill="currentColor" aria-label="Review left" />}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

async function TechnicianHome({ user, bonus }: { user: CurrentUser; bonus: number }) {
  const periods = [resolvePeriod("today"), resolvePeriod("week"), resolvePeriod("month")];
  const labels = ["Today", "This week", "This month"];
  const totals = await Promise.all(periods.map((p) => totalsByTechnician(user, { from: p.from, to: p.to })));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Hi, {user.name.split(" ")[0]}</h1>
        <p className="text-sm text-slate-500">{fmtDate(todayStr(), { weekday: "long", month: "long", day: "numeric" })}</p>
      </div>
      <Link href="/reports/new" className="btn w-full py-4 text-base"><Plus size={20} /> New job report</Link>
      {totals.map((rows, i) => {
        const r = rows[0];
        return (
          <div key={labels[i]} className="card">
            <h2 className="mb-2 font-semibold">{labels[i]}</h2>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div><p className="text-xs text-slate-500">Jobs</p><p className="text-lg font-semibold tabular-nums">{r?.jobs ?? 0}</p></div>
              <div><p className="text-xs text-slate-500">Job total</p><p className="text-lg font-semibold tabular-nums">{money(r?.revenue ?? 0)}</p></div>
              <div><p className="text-xs text-slate-500">Reviews · bonus</p><p className="text-lg font-semibold tabular-nums">{r?.reviews ?? 0} · {money((r?.reviews ?? 0) * bonus)}</p></div>
            </div>
          </div>
        );
      })}
      <Link href="/reports" className="block text-center text-sm text-brand-600 hover:underline">See all my reports</Link>
    </div>
  );
}

type LeaderRow = { name: string; jobs: number; revenue: number };

/** Who did the most jobs and who brought in the most money. Ties are shown together. */
function Leaders({ title, rows }: { title: string; rows: LeaderRow[] }) {
  const top = (k: "jobs" | "revenue") => {
    const max = Math.max(0, ...rows.map((r) => r[k]));
    return { max, names: rows.filter((r) => r[k] === max && max > 0).map((r) => r.name) };
  };
  const jobs = top("jobs"), money$ = top("revenue");
  return (
    <div className="card">
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><Trophy size={18} className="text-amber-500" /> Winners · {title}</h2>
      {rows.length === 0 ? <p className="text-sm text-slate-500">No reports yet.</p> : (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/40">
            <p className="text-xs text-slate-500">Most jobs</p>
            <p className="mt-1 font-semibold">{jobs.names.join(" & ")}</p>
            <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{jobs.max} job{jobs.max === 1 ? "" : "s"}</p>
          </div>
          <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/40">
            <p className="text-xs text-slate-500">Most money</p>
            <p className="mt-1 font-semibold">{money$.names.join(" & ")}</p>
            <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{money(money$.max)}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
