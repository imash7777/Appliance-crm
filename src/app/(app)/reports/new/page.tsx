import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { technicianOptions } from "@/lib/report-data";
import { todayStr } from "@/lib/reports";
import { ReportForm } from "../report-form";

export const metadata = { title: "New report" };

export default async function NewReportPage() {
  const user = await requirePage("/reports");
  const technicians = user.role === "TECHNICIAN" ? undefined : (await technicianOptions()).filter((t) => t.status === "ACTIVE");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">New report</h1>
        <Link href="/reports" className="text-sm text-slate-500 hover:underline">Cancel</Link>
      </div>
      <ReportForm
        technicians={technicians}
        initial={{
          workDate: todayStr(), jobNumber: "", appliance: "", problem: "", workDone: "",
          amount: "", paymentMethod: "", reviewLeft: "", notes: "", parts: [],
        }}
      />
    </div>
  );
}
