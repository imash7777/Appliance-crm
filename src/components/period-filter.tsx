import Link from "next/link";
import { PERIODS, fmtDate, type PeriodKey } from "@/lib/reports";

type Props = {
  basePath: string;
  period: { key: PeriodKey; from: string; to: string };
  technicianId?: string;
  technicians?: { id: string; name: string }[];
  extra?: Record<string, string>;
};

/** Period chips + optional technician picker + custom dates. Plain links/GET form, no JavaScript needed. */
export function PeriodFilter({ basePath, period, technicianId, technicians, extra = {} }: Props) {
  const href = (key: PeriodKey) => {
    const q = new URLSearchParams({ ...extra, period: key });
    if (technicianId) q.set("tech", technicianId);
    return `${basePath}?${q}`;
  };
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap gap-2">
        {PERIODS.filter((p) => p.key !== "custom").map((p) => (
          <Link key={p.key} href={href(p.key)}
            className={`rounded-full border px-3 py-1.5 text-sm ${period.key === p.key ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"}`}>
            {p.label}
          </Link>
        ))}
      </div>
      <form action={basePath} className="flex flex-wrap items-end gap-2">
        {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <input type="hidden" name="period" value="custom" />
        <label className="text-xs text-slate-500">From<input type="date" name="from" defaultValue={period.from} className="input mt-1 w-auto" /></label>
        <label className="text-xs text-slate-500">To<input type="date" name="to" defaultValue={period.to} className="input mt-1 w-auto" /></label>
        {technicians && (
          <label className="text-xs text-slate-500">Technician
            <select name="tech" defaultValue={technicianId ?? ""} className="input mt-1 w-auto">
              <option value="">All technicians</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}
        <button className="btn">Apply</button>
      </form>
      <p className="text-xs text-slate-500">
        Showing {fmtDate(period.from)}{period.from !== period.to && ` – ${fmtDate(period.to)}`}. Weeks run Sunday to Saturday.
      </p>
    </div>
  );
}
