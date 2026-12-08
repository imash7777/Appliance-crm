import Link from "next/link";
import { Camera, Download, FileText, Link2, Plus, Star } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { listReports, technicianOptions } from "@/lib/report-data";
import { fmtDate, resolvePeriod, sourceLabel, PAYMENT_LABEL } from "@/lib/reports";
import { money } from "@/lib/format";
import { PeriodFilter } from "@/components/period-filter";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const user = await requirePage("/reports");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const period = resolvePeriod(str("period"), str("from"), str("to"));
  const isTech = user.role === "TECHNICIAN";
  const technicianId = isTech ? undefined : str("tech");
  const technicians = isTech ? undefined : await technicianOptions();
  const reports = await listReports(user, { from: period.from, to: period.to, technicianId });

  const total = reports.reduce((s, r) => s + r.amountCents, 0);
  const parts = reports.reduce((s, r) => s + r.partsCents, 0);
  const reviews = reports.filter((r) => r.reviewLeft).length;
  const saved = str("saved");
  const exportQs = new URLSearchParams({ from: period.from, to: period.to, ...(technicianId ? { tech: technicianId } : {}) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{isTech ? "My reports" : "Technician reports"}</h1>
        <div className="flex gap-2">
          {!isTech && (
            <a href={`/api/reports/export?${exportQs}`} className="btn bg-slate-700 hover:bg-slate-800"><Download size={16} /> Export CSV</a>
          )}
          <Link href="/reports/new" className="btn"><Plus size={16} /> New report</Link>
        </div>
      </div>

      {saved && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          {saved === "deleted" ? "Report deleted." : saved === "updated" ? "Report updated." : "Report submitted. Thank you!"}
        </p>
      )}

      <PeriodFilter basePath="/reports" period={period} technicianId={technicianId} technicians={technicians} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Jobs" value={String(reports.length)} />
        <Stat label="Job total" value={money(total)} />
        <Stat label="Parts" value={money(parts)} />
        <Stat label="Google reviews" value={String(reviews)} />
      </div>

      {reports.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">No reports in this period.</div>
      ) : (
        <div className="space-y-2">
          {reports.map((r) => (
            <Link key={r.id} href={`/reports/${r.id}`} className="card block hover:border-brand-500">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {fmtDate(r.workDate, { weekday: "short", month: "short", day: "numeric" })}
                    {!isTech && <> · <span className="font-medium text-slate-700 dark:text-slate-300">{r.technician.name}</span></>}
                    {" "}· Job {r.jobNumber}
                  </p>
                  <p className="truncate font-medium">{[r.appliance, r.problem].filter(Boolean).join(" – ") || "Job"}</p>
                  {r.parts.length > 0 && (
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      {r.parts.map((p) => (
                        <span key={p.id} className="inline-flex items-center gap-1">
                          {p.receiptId ? <Camera size={12} className="text-green-600" /> : <FileText size={12} className="text-slate-300" />}
                          {p.name} {money(p.costCents)} ({sourceLabel(p.source, p.sourceOther)})
                          {p.receiptUrl && <Link2 size={12} className="text-green-600" aria-label="Receipt link" />}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold tabular-nums">{money(r.amountCents)}</p>
                  {r.partsCents > 0 && <p className="text-xs tabular-nums text-slate-500">parts {money(r.partsCents)}</p>}
                  <p className="mt-1 text-xs">
                    {r.reviewLeft
                      ? <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400"><Star size={12} fill="currentColor" /> Review</span>
                      : <span className="text-slate-400">No review</span>}
                  </p>
                  {r.paymentMethod && <p className="text-xs text-slate-400">{PAYMENT_LABEL[r.paymentMethod]}</p>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
