import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requirePage } from "@/lib/auth";
import { technicianOptions } from "@/lib/report-data";
import { todayStr } from "@/lib/reports";
import { JobForm } from "../job-form";

export const metadata = { title: "New job" };

export default async function NewJobPage({ searchParams }: PageProps<"/jobs/new">) {
  await requirePage("/jobs/new");
  const sp = await searchParams;
  const techs = (await technicianOptions()).filter((x) => x.status === "ACTIVE");
  const fee = await db.query.repairServices.findFirst({ where: and(eq(t.repairServices.name, "Service Diagnostic fee"), eq(t.repairServices.status, "ACTIVE")) });
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">New job</h1>
        <Link href="/jobs" className="text-sm text-slate-500 hover:underline">Cancel</Link>
      </div>
      <JobForm
        technicians={techs.map((x) => ({ id: x.id, name: x.name }))}
        initial={{
          customerName: "", phone: str("phone"), email: "", street: "", city: "", state: "PA", zip: "", applianceType: "", brand: "", model: "", problem: "",
          technicianId: "", preferredDate: str("date") || todayStr(), timeWindow: "", confirmed: false, confirmedVia: "PHONE",
          serviceFee: fee ? String(fee.priceCents / 100) : "85", notes: "", adminNotes: "",
        }}
      />
    </div>
  );
}
