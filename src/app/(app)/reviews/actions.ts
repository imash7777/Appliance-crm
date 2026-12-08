"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { audit, requireRole } from "@/lib/auth";
import { isDateStr } from "@/lib/reports";
import { getSetting } from "@/lib/settings";
import { replyWarnings, suggestReplies, type Suggestion } from "@/lib/review-ai";

export type ReviewState = { error?: string };

export async function addReview(_prev: ReviewState, fd: FormData): Promise<ReviewState> {
  const user = await requireRole("ADMIN", "CALL_CENTER");
  const parsed = z.object({
    reviewerName: z.string().trim().min(1, "Enter the customer's name as shown on Google").max(120),
    rating: z.coerce.number().int().min(1, "Choose the star rating").max(5),
    comment: z.string().trim().max(5000).default(""),
    reviewDate: z.string().refine(isDateStr, "Pick the review date"),
    technicianId: z.string().max(64).optional(),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [row] = await db.insert(t.googleReviews).values({
    ...parsed.data, technicianId: parsed.data.technicianId || null, createdById: user.id,
  }).returning({ id: t.googleReviews.id });
  await audit("review.add", { userId: user.id, entity: "google_review", entityId: row.id });
  revalidatePath("/reviews");
  redirect(`/reviews/${row.id}?suggest=1`);
}

export async function getSuggestions(reviewId: string): Promise<{ suggestions?: Suggestion[]; error?: string }> {
  await requireRole("ADMIN", "CALL_CENTER");
  const r = await db.query.googleReviews.findFirst({ where: eq(t.googleReviews.id, reviewId) });
  if (!r) return { error: "Review not found." };
  const tech = r.technicianId ? await db.query.users.findFirst({ where: eq(t.users.id, r.technicianId), columns: { name: true } }) : null;
  try {
    const suggestions = await suggestReplies({
      company: (await getSetting<string>("company.name", "")) || "Iron Crest Appliance Repair",
      reviewerName: r.reviewerName, rating: r.rating, comment: r.comment,
      technicianFirstName: tech?.name.split(" ")[0] ?? null,
    });
    await db.update(t.googleReviews).set({ aiSuggestions: suggestions }).where(eq(t.googleReviews.id, reviewId));
    return { suggestions };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not get suggestions." };
  }
}

/** Checks a reply before it goes out: risky content + same text already used on another review */
export async function checkReply(reviewId: string, reply: string): Promise<string[]> {
  await requireRole("ADMIN", "CALL_CENTER");
  const r = await db.query.googleReviews.findFirst({ where: eq(t.googleReviews.id, reviewId), columns: { reviewerName: true } });
  const warnings = replyWarnings(reply, r?.reviewerName ?? "");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.googleReviews)
    .where(and(ne(t.googleReviews.id, reviewId), sql`lower(trim(${t.googleReviews.replyText})) = lower(trim(${reply}))`));
  if (n > 0) warnings.push(`This exact reply was already used on ${n} other review${n === 1 ? "" : "s"}. Change a few words so every reply is unique.`);
  return warnings;
}

export async function markReplied(reviewId: string, reply: string): Promise<ReviewState> {
  const user = await requireRole("ADMIN", "CALL_CENTER");
  const text = reply.trim();
  if (text.length < 2) return { error: "Write the reply first." };
  if (text.length > 4000) return { error: "Reply is too long (Google allows about 4,000 characters)." };
  await db.update(t.googleReviews).set({
    replyText: text, replyStatus: "REPLIED_MANUALLY", repliedById: user.id, repliedAt: new Date(),
  }).where(eq(t.googleReviews.id, reviewId));
  await audit("review.reply", { userId: user.id, entity: "google_review", entityId: reviewId });
  revalidatePath("/reviews");
  revalidatePath(`/reviews/${reviewId}`);
  return {};
}

export async function reopenReview(reviewId: string) {
  const user = await requireRole("ADMIN", "CALL_CENTER");
  await db.update(t.googleReviews).set({ replyStatus: "NEEDS_REPLY" }).where(eq(t.googleReviews.id, reviewId));
  await audit("review.reopen", { userId: user.id, entity: "google_review", entityId: reviewId });
  revalidatePath("/reviews");
  revalidatePath(`/reviews/${reviewId}`);
}
