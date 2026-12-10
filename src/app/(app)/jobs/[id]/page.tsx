import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { CheckCircle2, ClipboardCheck, Mail, MapPin, Navigation, Pencil, Phone, Trash2, TriangleAlert } from "lucide-react";
import { db, t } from "@/db";
import { jobStatusEnum } from "@/db/schema";
import { requirePage } from "@/lib/auth";
import { getJobFor } from "@/lib/jobs";
import { TECH_STATUSES } from "@/lib/jobs-shared";
import { fmtDate, PAYMENT_LABEL } from "@/lib/reports";
import { getSetting } from "@/lib/settings";
import { jobNo, money, STATUS_COLOR, STATUS_LABEL } from "@/lib/format";
import { ConfirmButton } from "@/components/confirm-button";
import { addItem, deleteJob, removeItem } from "../actions";
import { OnTheWay, SignaturePad, StatusSelect } from "./job-controls";

export const metadata = { title: "Job" };

const TZ = "America/New_York";
const dt = (d: Date) => d.toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export default async function JobPage({ params, searchParams }: PageProps<"/jobs/[id]">) {
  const user = await requirePage("/jobs");
  const { id } = await params;
  const sp = await searchParams;
  const job = await getJobFor(user, id);
  if (!job) notFound();
  const isOffice = user.role !== "TECHNICIAN";
  const isMine = job.technicianId === user.id;
  const canWork = isOffice || isMine;
  const services = await db.query.repairServices.findMany({ where: eq(t.repairServices.status, "ACTIVE"), orderBy: [asc(t.repairServices.name)] });
  const company = (await getSetting<string>("company.name", "")) || "Iron Crest Appliance Repair";
  const address = job.address ?? job.customer.address ?? "";
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
  const report = job.reports[0];
  const statusOptions = isOffice ? [...jobStatusEnum.enumValues] : TECH_STATUSES;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500"><Link href="/jobs" className="hover:underline">Jobs</Link> › {jobNo(job.number)}</p>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{job.title}</h1>
            <p className="text-sm text-slate-500">{jobNo(job.number)} · Placed on {dt(job.createdAt)}{job.createdBy && ` by ${job.createdBy.name}`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={directionsUrl} target="_blank" rel="noreferrer" className="btn bg-white text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"><Navigation size={16} /> Directions</a>
            {canWork && job.technician && <OnTheWay jobId={job.id} phone={job.customer.phone} techName={job.technician.name} company={company} />}
            {canWork && <SignaturePad jobId={job.id} />}
            {isOffice && <Link href={`/jobs/${job.id}/edit`} className="btn bg-white text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"><Pencil size={16} /> Update</Link>}
            {canWork && !report && job.technicianId && (isMine || isOffice) && job.status !== "COMPLETED" && (
              <Link href={`/reports/new?job=${job.id}`} className="btn bg-green-600 hover:bg-green-700"><ClipboardCheck size={16} /> Complete</Link>
            )}
            {user.role === "ADMIN" && (
              <form action={deleteJob.bind(null, job.id)}>
                <ConfirmButton message="Delete this job? This cannot be undone." className="btn bg-red-600 hover:bg-red-700"><Trash2 size={16} /> Delete</ConfirmButton>
              </form>
            )}
          </div>
        </div>
      </div>

      {sp.geo === "missing" && (
        <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <TriangleAlert size={16} /> We couldn&apos;t find this address on the map. Check it with Update (street, city, state, ZIP).
        </p>
      )}
      {job.onTheWayAt && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-200">🚐 Technician marked “on the way” at {dt(job.onTheWayAt)}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card">
          <h2 className="mb-3 font-semibold">Job details</h2>
          <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            <Row label="Job number">{jobNo(job.number)}</Row>
            <Row label="Status">{canWork ? <StatusSelect jobId={job.id} status={job.status} options={statusOptions} /> : <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_COLOR[job.status]}`}>{STATUS_LABEL[job.status]}</span>}</Row>
            <Row label="Technician">{job.technician?.name ?? <span className="text-slate-400">Not assigned</span>}</Row>
            <Row label="Date">{job.preferredDate ? fmtDate(job.preferredDate, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "—"}</Row>
            <Row label="Time window">{job.timeWindow ?? "—"}</Row>
            <Row label="Appointment">
              {job.confirmed
                ? <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400"><CheckCircle2 size={14} /> Confirmed{job.confirmedVia && ` by ${job.confirmedVia.toLowerCase()}`}</span>
                : <span className="text-amber-700 dark:text-amber-400">Not confirmed</span>}
            </Row>
            <Row label="Appliance">{[job.brand, job.applianceType].filter(Boolean).join(" ")}{job.model && <span className="text-slate-500"> · {job.model}</span>}</Row>
            <Row label="Problem">{job.problem}</Row>
          </dl>
        </div>

        <div className="card">
          <h2 className="mb-3 font-semibold">Customer</h2>
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700 dark:bg-slate-800 dark:text-brand-500">
              {job.customer.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="font-medium">{job.customer.name}</p>
              {job.customer.email && <p className="truncate text-xs text-slate-500">{job.customer.email}</p>}
            </div>
          </div>
          <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            <Row label="Phone">{job.customer.phone}</Row>
            <Row label="Address"><span className="text-right">{address}</span></Row>
          </dl>
          <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <a href={job.customer.email ? `mailto:${job.customer.email}` : undefined} aria-disabled={!job.customer.email} className={`flex flex-col items-center gap-1 rounded-lg border border-slate-200 py-3 dark:border-slate-700 ${job.customer.email ? "hover:bg-slate-50 dark:hover:bg-slate-800" : "pointer-events-none opacity-40"}`}><Mail size={18} className="text-brand-600" /> Email</a>
            <a href={`tel:${job.customer.phone.replace(/\D/g, "")}`} className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 py-3 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Phone size={18} className="text-brand-600" /> Call</a>
            <a href={mapsUrl} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 py-3 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><MapPin size={18} className="text-brand-600" /> Map</a>
          </div>
        </div>

        <div className="card">
          <h2 className="mb-3 font-semibold">Summary</h2>
          <dl className="divide-y divide-slate-100 text-sm tabular-nums dark:divide-slate-800">
            <Row label="Subtotal">{money(job.subtotalCents)}</Row>
            <Row label="Tax">{money(job.taxCents)}</Row>
            <Row label={<b>Total</b>}><b>{money(job.totalCents)}</b></Row>
            {report && <Row label="Customer paid">{money(report.amountCents)}{report.paymentMethod && ` · ${PAYMENT_LABEL[report.paymentMethod]}`}</Row>}
            {report && <Row label="Google review">{report.reviewLeft ? "Yes ⭐" : "No"}</Row>}
          </dl>
          {report && <Link href={`/reports/${report.id}`} className="mt-3 block text-sm text-brand-600 hover:underline">Open technician report →</Link>}
        </div>
      </div>

      <div className="card overflow-x-auto">
        <h2 className="mb-3 font-semibold">Job items <span className="text-sm font-normal text-slate-500">{job.lineItems.length} item(s)</span></h2>
        {job.lineItems.length > 0 && (
          <table className="mb-3 w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-800"><th className="py-2">Item</th><th className="py-2 text-right">Price</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Total</th><th /></tr>
            </thead>
            <tbody>
              {job.lineItems.map((li) => (
                <tr key={li.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2">{li.description}{li.kind === "PART" && <span className="ml-1 text-xs text-slate-500">(part)</span>}</td>
                  <td className="py-2 text-right">{money(li.unitPriceCents)}</td>
                  <td className="py-2 text-right">{li.quantity}</td>
                  <td className="py-2 text-right font-medium">{money(li.unitPriceCents * li.quantity)}</td>
                  <td className="py-2 text-right">
                    {canWork && <form action={removeItem.bind(null, job.id, li.id)}><button className="text-xs text-red-600 hover:underline">Remove</button></form>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {canWork && (
          <form action={addItem.bind(null, job.id)} className="grid gap-2 sm:grid-cols-[2fr_1fr_80px_auto]">
            <select name="serviceId" className="input" defaultValue="">
              <option value="">From price list… (or type below)</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name} – {money(s.priceCents)}</option>)}
            </select>
            <input name="price" inputMode="decimal" placeholder="Price $" className="input" />
            <input name="quantity" type="number" min={1} max={99} defaultValue={1} className="input" aria-label="Quantity" />
            <button className="btn">Add item</button>
            <input name="description" placeholder="Or write your own item (e.g. Drain pump)" className="input sm:col-span-3" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="kind" value="PART" /> It&apos;s a part</label>
          </form>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3">
          {job.notes && (<div><h2 className="font-semibold">Notes for the technician</h2><p className="mt-1 whitespace-pre-wrap text-sm">{job.notes}</p></div>)}
          {isOffice && (<div><h2 className="font-semibold">Internal notes</h2><p className="mt-1 whitespace-pre-wrap text-sm">{job.adminNotes || <span className="text-slate-400">None</span>}</p></div>)}
          {!job.notes && !isOffice && <p className="text-sm text-slate-500">No notes.</p>}
        </div>
        <div className="card">
          <h2 className="mb-2 font-semibold">Signature</h2>
          {job.signatureImage ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={job.signatureImage} alt="Customer signature" className="max-h-40 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700" />
              {job.signedAt && <p className="mt-1 text-xs text-slate-500">Signed {dt(job.signedAt)}</p>}
            </>
          ) : <p className="text-sm text-slate-500">Not signed yet.</p>}
        </div>
      </div>

      <div className="card">
        <h2 className="mb-2 font-semibold">History</h2>
        <ul className="space-y-1.5 text-sm">
          {job.statusHistory.map((h) => (
            <li key={h.id} className="flex flex-wrap gap-x-2">
              <span className="text-slate-500">{dt(h.createdAt)}</span>
              <span>{h.fromStatus && h.fromStatus !== h.toStatus ? `${STATUS_LABEL[h.fromStatus]} → ${STATUS_LABEL[h.toStatus]}` : h.fromStatus ? "" : STATUS_LABEL[h.toStatus]}</span>
              {h.note && <span className="text-slate-600 dark:text-slate-300">{h.note}</span>}
              {h.changedBy && <span className="text-slate-400">· {h.changedBy.name}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}
