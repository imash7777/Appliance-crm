import Link from "next/link";
import { Download, Star } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { listReports, technicianOptions, totalsByTechnician } from "@/lib/report-data";
import { DEFAULT_REVIEW_BONUS_CENTS, fmtDate, resolvePeriod } from "@/lib/reports";
import { getSetting } from "@/lib/settings";
import { calcPay, pct } from "@/lib/payroll";
import { money } from "@/lib/format";
import { PeriodFilter } from "@/components/period-filter";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Payroll" };

export default async function PayrollPage({ searchParams }: PageProps<"/payroll">) {
  const user = await requirePage("/payroll");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  // Pay is usually for the week that just ended
  const period = resolvePeriod(str("period") ?? "lastweek", str("from"), str("to"));
  const technicianId = str("tech") || undefined;
  const f = { from: period.from, to: period.to, technicianId };

  const [bonus, techs, rows, reports] = await Promise.all([
    getSetting<number>("reports.reviewBonusCents", DEFAULT_REVIEW_BONUS_CENTS),
    technicianOptions(),
    totalsByTechnician(user, f),
    listReports(user, f, 5000),
  ]);

  const pay = rows.map((r) => ({ ...r, ...calcPay(r, bonus) }));
  const sum = (k: "jobs" | "revenue" | "parts" | "afterParts" | "commission" | "reviews" | "reviewPay" | "total") =>
    pay.reduce((s, r) => s + r[k], 0);
  const exportQs = new URLSearchParams({ from: period.from, to: period.to, ...(technicianId ? { tech: technicianId } : {}) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Payroll</h1>
          <p className="text-sm text-slate-500">
            (Job total − parts) × salary % + reviews × {money(bonus)} ·{" "}
            {fmtDate(period.from)}{period.from !== period.to && ` – ${fmtDate(period.to)}`}
          </p>
        </div>
        <div className="flex gap-2 print:hidden">
          <a href={`/api/payroll/export?${exportQs}`} className="btn bg-slate-700 hover:bg-slate-800"><Download size={16} /> CSV</a>
          <PrintButton />
        </div>
      </div>

      <div className="print:hidden">
        <PeriodFilter basePath="/payroll" period={period} technicianId={technicianId} technicians={techs} />
      </div>

      <div className="card overflow-x-auto p-0">
        {pay.length === 0 ? <p className="p-4 text-sm text-slate-500">No reports in this period.</p> : (
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="px-4 py-2">Technician</th>
                <th className="px-4 py-2 text-right">Jobs</th>
                <th className="px-4 py-2 text-right">Job total</th>
                <th className="px-4 py-2 text-right">− Parts</th>
                <th className="px-4 py-2 text-right">After parts</th>
                <th className="px-4 py-2 text-right">× Salary %</th>
                <th className="px-4 py-2 text-right">= Salary</th>
                <th className="px-4 py-2 text-right">+ Reviews</th>
                <th className="px-4 py-2 text-right">Total pay</th>
              </tr>
            </thead>
            <tbody>
              {pay.map((r) => (
                <tr key={r.technicianId} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="px-4 py-2.5 font-medium">{r.name}</td>
                  <td className="px-4 py-2.5 text-right">{r.jobs}</td>
                  <td className="px-4 py-2.5 text-right">{money(r.revenue)}</td>
                  <td className="px-4 py-2.5 text-right">{money(r.parts)}</td>
                  <td className="px-4 py-2.5 text-right">{money(r.afterParts)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Link href="/technicians" className="hover:underline print:no-underline" title="Change on the Team page">{pct(r.commissionBps)}</Link>
                  </td>
                  <td className="px-4 py-2.5 text-right">{money(r.commission)}</td>
                  <td className="px-4 py-2.5 text-right">{r.reviews} × {money(bonus)} = {money(r.reviewPay)}</td>
                  <td className="px-4 py-2.5 text-right text-base font-semibold">{money(r.total)}</td>
                </tr>
              ))}
            </tbody>
            {pay.length > 1 && (
              <tfoot className="font-semibold">
                <tr>
                  <td className="px-4 py-2.5">All technicians</td>
                  <td className="px-4 py-2.5 text-right">{sum("jobs")}</td>
                  <td className="px-4 py-2.5 text-right">{money(sum("revenue"))}</td>
                  <td className="px-4 py-2.5 text-right">{money(sum("parts"))}</td>
                  <td className="px-4 py-2.5 text-right">{money(sum("afterParts"))}</td>
                  <td />
                  <td className="px-4 py-2.5 text-right">{money(sum("commission"))}</td>
                  <td className="px-4 py-2.5 text-right">{money(sum("reviewPay"))}</td>
                  <td className="px-4 py-2.5 text-right text-base">{money(sum("total"))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>

      {pay.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold">Job details</h2>
          {pay.map((r) => {
            const jobs = reports.filter((x) => x.technicianId === r.technicianId);
            return (
              <details key={r.technicianId} className="card break-inside-avoid" open={pay.length === 1}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                  <span className="font-medium">{r.name}</span>
                  <span className="text-sm text-slate-500">{r.jobs} jobs · pay <b className="text-slate-900 dark:text-slate-100">{money(r.total)}</b></span>
                </summary>
                <table className="mt-3 w-full text-sm tabular-nums">
                  <thead className="text-left text-xs text-slate-500">
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <th className="py-1.5">Date</th><th className="py-1.5">Job</th>
                      <th className="py-1.5 text-right">Job total</th><th className="py-1.5 text-right">Parts</th>
                      <th className="py-1.5 text-right">After parts</th><th className="py-1.5 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                        <td className="py-1.5">{fmtDate(j.workDate, { month: "numeric", day: "numeric" })}</td>
                        <td className="py-1.5">
                          <Link href={`/reports/${j.id}`} className="hover:underline">{j.jobNumber}</Link>
                          <span className="text-slate-500"> {[j.appliance, j.problem].filter(Boolean).join(" – ")}</span>
                        </td>
                        <td className="py-1.5 text-right">{money(j.amountCents)}</td>
                        <td className="py-1.5 text-right">{money(j.partsCents)}</td>
                        <td className="py-1.5 text-right">{money(j.amountCents - j.partsCents)}</td>
                        <td className="py-1.5 text-right">{j.reviewLeft ? <Star size={14} className="inline text-green-600" fill="currentColor" aria-label="Yes" /> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
                  ({money(r.revenue)} − {money(r.parts)}) × {pct(r.commissionBps)} = {money(r.commission)}
                  {" "}+ {r.reviews} review{r.reviews === 1 ? "" : "s"} × {money(bonus)} = {money(r.reviewPay)}
                  {" "}→ <b>{money(r.total)}</b>
                </p>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
