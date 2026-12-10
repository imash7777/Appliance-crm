import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getJobFor } from "@/lib/jobs";
import { technicianOptions } from "@/lib/report-data";
import { jobNo } from "@/lib/format";
import { JobForm } from "../../job-form";
import { splitAddress } from "@/lib/address-shared";

export const metadata = { title: "Edit job" };

export default async function EditJobPage({ params }: PageProps<"/jobs/[id]/edit">) {
  const user = await requireRole("ADMIN", "CALL_CENTER");
  const { id } = await params;
  const job = await getJobFor(user, id);
  if (!job) notFound();
  const techs = (await technicianOptions()).filter((x) => x.status === "ACTIVE" || x.id === job.technicianId);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Edit {jobNo(job.number)}</h1>
        <Link href={`/jobs/${job.id}`} className="text-sm text-slate-500 hover:underline">Cancel</Link>
      </div>
      <JobForm
        technicians={techs.map((x) => ({ id: x.id, name: x.name }))}
        initial={{
          id: job.id, customerName: job.customer.name, phone: job.customer.phone, email: job.customer.email ?? "",
          ...splitAddress(job.address ?? job.customer.address ?? ""), applianceType: job.applianceType ?? "", brand: job.brand ?? "",
          model: job.model ?? "", problem: job.problem ?? "", technicianId: job.technicianId ?? "",
          preferredDate: job.preferredDate ?? "", timeWindow: job.timeWindow ?? "", confirmed: job.confirmed,
          confirmedVia: job.confirmedVia ?? "PHONE", serviceFee: "", notes: job.notes ?? "", adminNotes: job.adminNotes ?? "",
        }}
      />
    </div>
  );
}
