import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requirePage } from "@/lib/auth";
import { fmtDate } from "@/lib/reports";
import { aiConfigured, type Suggestion } from "@/lib/review-ai";
import { Stars } from "../stars";
import { ReplyPanel } from "./reply-panel";
import { reopenReview } from "../actions";

export const metadata = { title: "Reply to review" };

export default async function ReviewPage({ params, searchParams }: PageProps<"/reviews/[id]">) {
  await requirePage("/reviews");
  const { id } = await params;
  const sp = await searchParams;
  const r = await db.query.googleReviews.findFirst({
    where: eq(t.googleReviews.id, id),
    with: { technician: { columns: { name: true } }, repliedBy: { columns: { name: true } } },
  });
  if (!r) notFound();
  const replied = r.replyStatus !== "NEEDS_REPLY";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/reviews" className="text-sm text-slate-500 hover:underline">← All reviews</Link>
      <div className="card">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">{r.reviewerName}</p>
          <Stars n={r.rating} />
        </div>
        <p className="text-xs text-slate-500">{fmtDate(r.reviewDate)}{r.technician && ` · Technician: ${r.technician.name}`}</p>
        <p className="mt-3 whitespace-pre-wrap">{r.comment || <i className="text-slate-500">No text, stars only</i>}</p>
        {replied && r.repliedBy && r.repliedAt && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-green-50 p-2 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
            <span>Replied by {r.repliedBy.name} on {r.repliedAt.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
            <form action={reopenReview.bind(null, r.id)}><button className="text-xs underline">Move back to “Needs reply”</button></form>
          </div>
        )}
      </div>
      <ReplyPanel
        reviewId={r.id}
        initialSuggestions={(r.aiSuggestions as Suggestion[] | null) ?? []}
        initialReply={r.replyText ?? ""}
        replied={replied}
        autoSuggest={sp.suggest === "1"}
        aiReady={aiConfigured()}
      />
    </div>
  );
}
