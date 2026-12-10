import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db, t } from "@/db";
import { jobStatusEnum, type JobStatus } from "@/db/schema";
import { requirePage } from "@/lib/auth";
import { jobScope } from "@/lib/jobs";
import { OPEN_STATUSES } from "@/lib/jobs-shared";
import { technicianOptions } from "@/lib/report-data";
import { isDateStr, todayStr } from "@/lib/reports";
import { jobNo, STATUS_LABEL } from "@/lib/format";
import { JobsMap, type MapJob } from "./jobs-map";

export const metadata = { title: "Map" };

export default async function MapPage({ searchParams }: PageProps<"/map">) {
  const user = await requirePage("/map");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const today = todayStr();
  const from = isDateStr(str("from")) ? str("from") : today;
  const to = isDateStr(str("to")) && str("to") >= from ? str("to") : from;
  const isOffice = user.role !== "TECHNICIAN";
  const tech = isOffice ? str("tech") : "";
  const statusParam = str("status");
  const status = (jobStatusEnum.enumValues as readonly string[]).includes(statusParam) ? (statusParam as JobStatus) : null;

  const [rows, techs] = await Promise.all([
    db.select({
      id: t.jobs.id, number: t.jobs.number, title: t.jobs.title, status: t.jobs.status, lat: t.jobs.latitude, lng: t.jobs.longitude,
      address: t.jobs.address, date: t.jobs.preferredDate, timeWindow: t.jobs.timeWindow, confirmed: t.jobs.confirmed,
      totalCents: t.jobs.totalCents, adminNotes: t.jobs.adminNotes, notes: t.jobs.notes,
      customer: t.customers.name, phone: t.customers.phone, techName: t.users.name,
    })
      .from(t.jobs)
      .innerJoin(t.customers, eq(t.jobs.customerId, t.customers.id))
      .leftJoin(t.users, eq(t.jobs.technicianId, t.users.id))
      .where(and(jobScope(user), gte(t.jobs.preferredDate, from), lte(t.jobs.preferredDate, to),
        status ? eq(t.jobs.status, status) : inArray(t.jobs.status, OPEN_STATUSES),
        tech ? eq(t.jobs.technicianId, tech) : undefined))
      .orderBy(asc(t.jobs.preferredDate), asc(t.jobs.windowStart)),
    isOffice ? technicianOptions() : Promise.resolve([]),
  ]);

  const jobs: MapJob[] = rows.map((r) => ({
    ...r, label: jobNo(r.number), statusLabel: STATUS_LABEL[r.status],
    notes: isOffice ? r.adminNotes || r.notes : r.notes,
  }));
  const missing = jobs.filter((j) => j.lat == null || j.lng == null);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-2xl font-semibold">Map</h1>
        <p className="text-sm text-slate-500">{isOffice ? "Active jobs and where they are" : "Your jobs and where they are"}</p>
      </div>
      <form className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-slate-500">From<input type="date" name="from" defaultValue={from} className="input mt-1 w-auto" /></label>
        <label className="text-xs text-slate-500">To<input type="date" name="to" defaultValue={to} className="input mt-1 w-auto" /></label>
        <label className="text-xs text-slate-500">Status
          <select name="status" defaultValue={status ?? ""} className="input mt-1 w-auto">
            <option value="">All open jobs</option>
            {jobStatusEnum.enumValues.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        {isOffice && (
          <label className="text-xs text-slate-500">Technician
            <select name="tech" defaultValue={tech} className="input mt-1 w-auto">
              <option value="">All technicians</option>
              {techs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        )}
        <button className="btn">Show</button>
        <a href="/map" className="px-2 py-2 text-sm text-slate-500 hover:underline">Clear</a>
      </form>
      <JobsMap jobs={jobs.filter((j) => j.lat != null && j.lng != null)} />
      {missing.length > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          {missing.length} job{missing.length === 1 ? "" : "s"} not on the map because the address wasn&apos;t found:{" "}
          {missing.map((m, i) => <span key={m.id}>{i > 0 && ", "}<a href={`/jobs/${m.id}`} className="underline">{m.label}</a></span>)}
        </p>
      )}
    </div>
  );
}
