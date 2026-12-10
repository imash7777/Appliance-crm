"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { jobStatusEnum, type JobStatus } from "@/db/schema";
import { audit, requireRole, requireUser } from "@/lib/auth";
import { findCustomerByPhone, formatPhone, geocode, getJobFor, logStatus, recalcTotals } from "@/lib/jobs";
import { TECH_STATUSES, TIME_WINDOWS } from "@/lib/jobs-shared";
import { isDateStr, parseMoney } from "@/lib/reports";
import { joinAddress } from "@/lib/address-shared";

export type JobFormState = { error?: string; fieldErrors?: Record<string, string> };

const jobSchema = z.object({
  id: z.string().optional(),
  customerName: z.string().trim().min(1, "Enter the customer's name").max(120),
  phone: z.string().trim().min(7, "Enter the phone number").max(30),
  email: z.string().trim().max(200).optional().default(""),
  street: z.string().trim().min(3, "Enter the street address").max(200),
  city: z.string().trim().min(2, "Enter the city").max(80),
  state: z.string().trim().regex(/^[A-Za-z]{2}$/, "2 letters, like PA"),
  zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/, "5-digit ZIP"),
  applianceType: z.string().trim().min(1, "Choose the appliance").max(60),
  brand: z.string().trim().max(60).optional().default(""),
  model: z.string().trim().max(80).optional().default(""),
  problem: z.string().trim().min(2, "Describe the problem").max(300),
  technicianId: z.string().max(64).optional().default(""),
  preferredDate: z.string().refine(isDateStr, "Pick the appointment date"),
  timeWindow: z.string().trim().min(1, "Pick the time window").max(40),
  confirmed: z.string().optional(),
  confirmedVia: z.enum(["", "SMS", "EMAIL", "PHONE"]).optional().default(""),
  serviceFee: z.string().max(20).optional().default(""),
  notes: z.string().trim().max(3000).optional().default(""),
  adminNotes: z.string().trim().max(3000).optional().default(""),
});

export async function saveJob(_prev: JobFormState, fd: FormData): Promise<JobFormState> {
  const user = await requireRole("ADMIN", "CALL_CENTER");
  const parsed = jobSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }
  const v = { ...parsed.data, state: parsed.data.state.toUpperCase() };
  const address = joinAddress(v);
  if (v.email && !z.string().email().safeParse(v.email).success) return { error: "Email looks wrong.", fieldErrors: { email: "Check the email" } };
  const feeCents = v.serviceFee ? parseMoney(v.serviceFee) : 0;
  if (feeCents === null) return { error: "Service fee must be a number.", fieldErrors: { serviceFee: "Like 85" } };
  if (v.technicianId) {
    const tech = await db.query.users.findFirst({ where: and(eq(t.users.id, v.technicianId), eq(t.users.status, "ACTIVE")) });
    if (!tech) return { error: "Choose an active technician.", fieldErrors: { technicianId: "Choose again" } };
  }
  const windowStart = TIME_WINDOWS.find((w) => w.label === v.timeWindow)?.start ?? null;
  const phone = formatPhone(v.phone);

  // Customer: reuse by phone number, update their details
  let customer = await findCustomerByPhone(phone);
  if (customer) {
    await db.update(t.customers).set({ name: v.customerName, email: v.email || customer.email, address, city: v.city, state: v.state, zip: v.zip }).where(eq(t.customers.id, customer.id));
  } else {
    [customer] = await db.insert(t.customers).values({ name: v.customerName, phone, email: v.email || null, address, city: v.city, state: v.state, zip: v.zip }).returning();
  }

  const existing = v.id ? await db.query.jobs.findFirst({ where: eq(t.jobs.id, v.id) }) : null;
  if (v.id && !existing) return { error: "Job not found." };
  const addressChanged = !existing || existing.address !== address;
  // Picked from the suggestions → we already know where it is on the map
  const pickedLat = Number(fd.get("lat")), pickedLng = Number(fd.get("lng"));
  const picked = fd.get("lat") && Number.isFinite(pickedLat) && Number.isFinite(pickedLng) && Math.abs(pickedLat) <= 90 && Math.abs(pickedLng) <= 180
    ? { lat: pickedLat, lng: pickedLng } : null;
  const geo = addressChanged ? picked ?? (await geocode(address)) : null;

  const values = {
    title: `${v.brand ? v.brand + " " : ""}${v.applianceType} – ${v.problem}`.slice(0, 200),
    applianceType: v.applianceType, brand: v.brand || null, model: v.model || null, problem: v.problem,
    customerId: customer.id, address,
    ...(addressChanged ? { latitude: geo?.lat ?? null, longitude: geo?.lng ?? null } : {}),
    technicianId: v.technicianId || null,
    preferredDate: v.preferredDate, timeWindow: v.timeWindow, windowStart,
    confirmed: !!v.confirmed, confirmedVia: v.confirmed && v.confirmedVia ? v.confirmedVia : null,
    notes: v.notes || null, adminNotes: v.adminNotes || null,
  };

  let jobId: string;
  if (existing) {
    // Assigning a technician to a new order moves it to Assigned
    const status: JobStatus = existing.status === "NEW_ORDER" && values.technicianId ? "ASSIGNED" : existing.status;
    await db.update(t.jobs).set({ ...values, status }).where(eq(t.jobs.id, existing.id));
    if (status !== existing.status) await logStatus(existing.id, existing.status, status, user.id, "Technician assigned");
    jobId = existing.id;
    await audit("job.update", { userId: user.id, entity: "job", entityId: jobId });
  } else {
    const status: JobStatus = values.technicianId ? "ASSIGNED" : "NEW_ORDER";
    const [job] = await db.insert(t.jobs).values({ ...values, status, createdById: user.id }).returning({ id: t.jobs.id });
    jobId = job.id;
    await logStatus(jobId, null, status, user.id, "Job created");
    if (feeCents && feeCents > 0) {
      await db.insert(t.jobLineItems).values({ jobId, kind: "SERVICE", description: "Service call fee", quantity: 1, unitPriceCents: feeCents });
      await recalcTotals(jobId);
    }
    await audit("job.create", { userId: user.id, entity: "job", entityId: jobId });
  }
  revalidatePath("/jobs"); revalidatePath("/schedule"); revalidatePath("/map");
  redirect(`/jobs/${jobId}${geo === null && addressChanged ? "?geo=missing" : ""}`);
}

export async function changeStatus(jobId: string, status: string, note?: string) {
  const user = await requireUser();
  const job = await getJobFor(user, jobId);
  if (!job) throw new Error("Job not found");
  if (!(jobStatusEnum.enumValues as readonly string[]).includes(status)) throw new Error("Bad status");
  const to = status as JobStatus;
  if (user.role === "TECHNICIAN" && !TECH_STATUSES.includes(to)) throw new Error("Not allowed");
  if (to === job.status) return;
  await db.update(t.jobs).set({ status: to, ...(to === "COMPLETED" ? { completedAt: new Date() } : {}) }).where(eq(t.jobs.id, jobId));
  await logStatus(jobId, job.status, to, user.id, note?.slice(0, 300));
  await audit("job.status", { userId: user.id, entity: "job", entityId: jobId, details: { from: job.status, to } });
  revalidatePath(`/jobs/${jobId}`); revalidatePath("/jobs"); revalidatePath("/schedule"); revalidatePath("/map");
}

export async function markOnTheWay(jobId: string, eta: string) {
  const user = await requireUser();
  const job = await getJobFor(user, jobId);
  if (!job) throw new Error("Job not found");
  await db.update(t.jobs).set({ onTheWayAt: new Date() }).where(eq(t.jobs.id, jobId));
  await db.insert(t.jobStatusHistory).values({ jobId, fromStatus: job.status, toStatus: job.status, changedById: user.id, note: `On the way – arriving in about ${eta.slice(0, 30)}` });
  revalidatePath(`/jobs/${jobId}`);
}

export async function saveSignature(jobId: string, dataUrl: string) {
  const user = await requireUser();
  const job = await getJobFor(user, jobId);
  if (!job) return { error: "Job not found" };
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 400_000) return { error: "Signature could not be saved. Try again." };
  await db.update(t.jobs).set({ signatureImage: dataUrl, signedAt: new Date() }).where(eq(t.jobs.id, jobId));
  await audit("job.signature", { userId: user.id, entity: "job", entityId: jobId });
  revalidatePath(`/jobs/${jobId}`);
  return {};
}

export async function addItem(jobId: string, fd: FormData) {
  const user = await requireUser();
  const job = await getJobFor(user, jobId);
  if (!job) throw new Error("Job not found");
  const serviceId = String(fd.get("serviceId") ?? "");
  const qty = Math.max(1, Math.min(99, Number(fd.get("quantity") ?? 1) || 1));
  let description = String(fd.get("description") ?? "").trim().slice(0, 200);
  let price = parseMoney(fd.get("price"));
  let kind: "SERVICE" | "PART" = String(fd.get("kind")) === "PART" ? "PART" : "SERVICE";
  if (serviceId) {
    const svc = await db.query.repairServices.findFirst({ where: eq(t.repairServices.id, serviceId) });
    if (svc) { description ||= svc.name; if (!fd.get("price")) price = svc.priceCents; kind = "SERVICE"; }
  }
  if (!description || price === null) return;
  await db.insert(t.jobLineItems).values({ jobId, kind, repairServiceId: serviceId || null, description, quantity: qty, unitPriceCents: price });
  await recalcTotals(jobId);
  revalidatePath(`/jobs/${jobId}`);
}

export async function removeItem(jobId: string, itemId: string) {
  const user = await requireUser();
  const job = await getJobFor(user, jobId);
  if (!job) throw new Error("Job not found");
  await db.delete(t.jobLineItems).where(and(eq(t.jobLineItems.id, itemId), eq(t.jobLineItems.jobId, jobId)));
  await recalcTotals(jobId);
  revalidatePath(`/jobs/${jobId}`);
}

export async function deleteJob(jobId: string) {
  const user = await requireRole("ADMIN");
  await db.delete(t.jobs).where(eq(t.jobs.id, jobId));
  await audit("job.delete", { userId: user.id, entity: "job", entityId: jobId });
  revalidatePath("/jobs"); revalidatePath("/schedule"); revalidatePath("/map");
  redirect("/jobs?deleted=1");
}
