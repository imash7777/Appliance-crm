"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { audit, requireUser } from "@/lib/auth";
import { getJobFor, logStatus } from "@/lib/jobs";
import { isDateStr, isHttpUrl, parseMoney, PART_SOURCES, PAYMENT_METHODS, RECEIPT_REQUIRED_OVER_CENTS } from "@/lib/reports";

export type SaveState = { error?: string; fieldErrors?: Record<string, string> };

const partSchema = z.object({
  name: z.string().trim().min(1, "Part name is required").max(200),
  cost: z.string().max(20),
  source: z.enum(PART_SOURCES),
  sourceOther: z.string().trim().max(100).optional().default(""),
  receiptId: z.string().max(64).optional().nullable(),
  receiptUrl: z.string().trim().max(2000).optional().default(""),
});

export async function saveReport(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser();
  const reportId = String(formData.get("id") ?? "") || null;

  let partsRaw: unknown = [];
  try { partsRaw = JSON.parse(String(formData.get("parts") ?? "[]")); } catch { return { error: "Parts could not be read. Try again." }; }
  const parts = z.array(partSchema).max(20).safeParse(partsRaw);
  if (!parts.success) return { error: parts.error.issues[0]?.message ?? "Check the parts." };

  const fieldErrors: Record<string, string> = {};
  const workDate = String(formData.get("workDate") ?? "");
  const jobNumber = String(formData.get("jobNumber") ?? "").trim();
  const amountCents = parseMoney(formData.get("amount"));
  const paymentRaw = String(formData.get("paymentMethod") ?? "");
  const paymentMethod = (PAYMENT_METHODS as readonly string[]).includes(paymentRaw) ? (paymentRaw as (typeof PAYMENT_METHODS)[number]) : null;
  const review = String(formData.get("reviewLeft") ?? "");
  const filled = (k: string) => String(formData.get(k) ?? "").trim() !== "";
  // Every field is required (only Notes is optional)
  if (!isDateStr(workDate)) fieldErrors.workDate = "Pick the date";
  if (!jobNumber) fieldErrors.jobNumber = "Enter the job number";
  if (!filled("appliance")) fieldErrors.appliance = "Choose the appliance";
  if (!filled("problem")) fieldErrors.problem = "Write the problem";
  if (!filled("workDone")) fieldErrors.workDone = "Write what you did";
  if (!filled("amount") || amountCents === null) fieldErrors.amount = "Enter the job cost, like 250 or 249.99";
  if (!paymentMethod) fieldErrors.paymentMethod = "Choose how the customer paid";
  if (review !== "yes" && review !== "no") fieldErrors.reviewLeft = "Did the customer leave a Google review?";

  const partRows = parts.data.map((p) => ({ ...p, costCents: p.cost.trim() === "" ? null : parseMoney(p.cost) }));
  if (partRows.some((p) => p.costCents === null)) fieldErrors.parts = "Enter the cost of every part, like 34 or 21.50";
  else if (partRows.some((p) => p.source === "Other" && !p.sourceOther)) fieldErrors.parts = "Write where you bought the part";
  else if (partRows.some((p) => p.receiptUrl && !isHttpUrl(p.receiptUrl))) fieldErrors.parts = "The receipt link must start with https://";
  // Technicians: parts over $50 need a receipt photo AND a receipt link (office staff entering old reports may skip)
  else if (user.role === "TECHNICIAN" && partRows.some((p) => (p.costCents ?? 0) > RECEIPT_REQUIRED_OVER_CENTS && (!p.receiptId || !p.receiptUrl)))
    fieldErrors.parts = "Parts over $50 need a receipt photo and a receipt link";
  if (Object.keys(fieldErrors).length) return { error: "Please fix the highlighted fields.", fieldErrors };

  // Who the report belongs to: technicians always themselves; office can pick
  let technicianId = user.id;
  if (user.role !== "TECHNICIAN") {
    const chosen = String(formData.get("technicianId") ?? "");
    const tech = chosen ? await db.query.users.findFirst({ where: eq(t.users.id, chosen) }) : null;
    if (!tech) return { error: "Choose the technician.", fieldErrors: { technicianId: "Choose the technician" } };
    technicianId = tech.id;
  }

  // Editing: technicians may only edit their own reports
  if (reportId) {
    const existing = await db.query.jobReports.findFirst({ where: eq(t.jobReports.id, reportId) });
    if (!existing || (user.role === "TECHNICIAN" && existing.technicianId !== user.id)) return { error: "Report not found." };
  }

  // Receipts: technicians may only attach photos they uploaded themselves
  const receiptIds = partRows.map((p) => p.receiptId).filter((x): x is string => !!x);
  if (receiptIds.length) {
    const found = await db.select({ id: t.receipts.id, by: t.receipts.uploadedById }).from(t.receipts).where(inArray(t.receipts.id, receiptIds));
    const ok = new Set(found.filter((r) => user.role !== "TECHNICIAN" || r.by === user.id || r.by === technicianId).map((r) => r.id));
    for (const p of partRows) if (p.receiptId && !ok.has(p.receiptId)) p.receiptId = null;
  }

  // Report that closes a scheduled job
  const jobIdRaw = String(formData.get("jobId") ?? "");
  const linkedJob = jobIdRaw ? await getJobFor(user, jobIdRaw) : null;

  const values = {
    ...(linkedJob ? { jobId: linkedJob.id } : {}),
    technicianId,
    workDate,
    jobNumber,
    appliance: String(formData.get("appliance") ?? "").trim() || null,
    problem: String(formData.get("problem") ?? "").trim().slice(0, 300) || null,
    workDone: String(formData.get("workDone") ?? "").trim().slice(0, 2000) || null,
    amountCents: amountCents!,
    paymentMethod,
    reviewLeft: review === "yes",
    notes: String(formData.get("notes") ?? "").trim().slice(0, 2000) || null,
  };

  const savedId = await db.transaction(async (tx) => {
    let id = reportId;
    if (id) {
      await tx.update(t.jobReports).set(values).where(eq(t.jobReports.id, id));
      await tx.delete(t.reportParts).where(eq(t.reportParts.reportId, id));
    } else {
      [{ id }] = await tx.insert(t.jobReports).values(values).returning({ id: t.jobReports.id });
    }
    if (partRows.length) {
      await tx.insert(t.reportParts).values(partRows.map((p) => ({
        reportId: id!, name: p.name, costCents: p.costCents!, source: p.source,
        sourceOther: p.source === "Other" ? p.sourceOther : null, receiptId: p.receiptId || null,
        receiptUrl: p.receiptUrl || null,
      })));
    }
    return id!;
  });

  if (linkedJob && linkedJob.status !== "COMPLETED") {
    await db.update(t.jobs).set({ status: "COMPLETED", completedAt: new Date(), paymentMethod: values.paymentMethod }).where(eq(t.jobs.id, linkedJob.id));
    await logStatus(linkedJob.id, linkedJob.status, "COMPLETED", user.id, "Completed with technician report");
    revalidatePath(`/jobs/${linkedJob.id}`); revalidatePath("/jobs"); revalidatePath("/schedule"); revalidatePath("/map");
  }
  await audit(reportId ? "report.update" : "report.create", { userId: user.id, entity: "job_report", entityId: savedId });
  revalidatePath("/reports");
  revalidatePath("/");
  redirect(`/reports?saved=${reportId ? "updated" : "created"}`);
}

export async function deleteReport(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const where = user.role === "TECHNICIAN"
    ? and(eq(t.jobReports.id, id), eq(t.jobReports.technicianId, user.id))
    : eq(t.jobReports.id, id);
  const deleted = await db.delete(t.jobReports).where(where).returning({ id: t.jobReports.id });
  if (deleted.length) await audit("report.delete", { userId: user.id, entity: "job_report", entityId: id });
  revalidatePath("/reports");
  revalidatePath("/");
  redirect("/reports?saved=deleted");
}
