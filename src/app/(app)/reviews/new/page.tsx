import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { technicianOptions } from "@/lib/report-data";
import { todayStr } from "@/lib/reports";
import { NewReviewForm } from "./review-form";

export const metadata = { title: "Add review" };

export default async function NewReviewPage() {
  await requirePage("/reviews");
  const techs = (await technicianOptions()).filter((t) => t.status === "ACTIVE");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Add a Google review</h1>
        <Link href="/reviews" className="text-sm text-slate-500 hover:underline">Cancel</Link>
      </div>
      <NewReviewForm today={todayStr()} technicians={techs.map((t) => ({ id: t.id, name: t.name }))} />
    </div>
  );
}
