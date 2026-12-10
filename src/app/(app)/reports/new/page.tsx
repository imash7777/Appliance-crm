import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { technicianOptions } from "@/lib/report-data";
import { APPLIANCES, centsToInput, todayStr } from "@/lib/reports";
import { getJobFor } from "@/lib/jobs";
import { jobNo } from "@/lib/format";
import { ReportForm } from "../report-form";

export const metadata = { title: "New report" };

export default async function NewReportPage({ searchParams }: PageProps<"/reports/new">) {
  const user = await requirePage("/reports");
  const sp = await searchParams;
  const technicians = user.role === "TECHNICIAN" ? undefined : (await technicianOptions()).filter((t) => t.status === "ACTIVE");
  // Opened from a scheduled job ("Complete") → fill in what we already know
  const job = typeof sp.job === "string" ? await getJobFor(user, sp.job) : null;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{job ? `Complete ${jobNo(job.number)}` : "New report"}</h1>
        <Link href={job ? `/jobs/${job.id}` : "/reports"} className="text-sm text-slate-500 hover:underline">Cancel</Link>
      </div>
      {job && <p className="text-sm text-slate-500">{job.customer.name} · {job.address}</p>}
      <ReportForm
        technicians={technicians}
        initial={{
          jobId: job?.id,
          technicianId: job?.technicianId ?? undefined,
          workDate: todayStr(),
          jobNumber: job ? jobNo(job.number) : "",
          appliance: job?.applianceType && (APPLIANCES as readonly string[]).includes(job.applianceType) ? job.applianceType : "",
          problem: job?.problem ?? "",
          workDone: "",
          amount: job && job.totalCents ? centsToInput(job.totalCents) : "",
          paymentMethod: "", reviewLeft: "", notes: "", parts: [],
        }}
      />
    </div>
  );
}
