import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { getReport, receiptTypes, technicianOptions } from "@/lib/report-data";
import { centsToInput, PART_SOURCES } from "@/lib/reports";
import { ReportForm } from "../report-form";
import { deleteReport } from "../actions";
import { ConfirmButton } from "@/components/confirm-button";

export const metadata = { title: "Edit report" };

export default async function EditReportPage({ params }: PageProps<"/reports/[id]">) {
  const user = await requirePage("/reports");
  const { id } = await params;
  const r = await getReport(user, id);
  if (!r) notFound();
  const types = await receiptTypes(r.parts.map((p) => p.receiptId).filter((x): x is string => !!x));
  const technicians = user.role === "TECHNICIAN" ? undefined : await technicianOptions();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Job {r.jobNumber}</h1>
          {user.role !== "TECHNICIAN" && <p className="text-sm text-slate-500">by {r.technician.name}</p>}
        </div>
        <Link href="/reports" className="text-sm text-slate-500 hover:underline">Back</Link>
      </div>
      <ReportForm
        technicians={technicians}
        initial={{
          id: r.id,
          technicianId: r.technicianId,
          workDate: r.workDate,
          jobNumber: r.jobNumber,
          appliance: r.appliance ?? "",
          problem: r.problem ?? "",
          workDone: r.workDone ?? "",
          amount: centsToInput(r.amountCents),
          paymentMethod: r.paymentMethod ?? "",
          reviewLeft: r.reviewLeft ? "yes" : "no",
          notes: r.notes ?? "",
          parts: r.parts.map((p) => ({
            key: p.id,
            name: p.name,
            cost: centsToInput(p.costCents),
            source: (PART_SOURCES as readonly string[]).includes(p.source) ? (p.source as (typeof PART_SOURCES)[number]) : "Other",
            sourceOther: p.sourceOther ?? "",
            receiptId: p.receiptId,
            receiptType: p.receiptId ? types.get(p.receiptId) ?? null : null,
            receiptUrl: p.receiptUrl ?? "",
          })),
        }}
      />
      <form action={deleteReport} className="pb-8 text-center">
        <input type="hidden" name="id" value={r.id} />
        <ConfirmButton message="Delete this report? This cannot be undone." className="text-sm text-red-600 hover:underline">Delete this report</ConfirmButton>
      </form>
    </div>
  );
}
