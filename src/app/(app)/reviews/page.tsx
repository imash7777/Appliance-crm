import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { ExternalLink, Plus } from "lucide-react";
import { db, t } from "@/db";
import { requirePage } from "@/lib/auth";
import { fmtDate } from "@/lib/reports";
import { aiConfigured } from "@/lib/review-ai";
import { Stars } from "./stars";

export const metadata = { title: "Google reviews" };

export default async function ReviewsPage({ searchParams }: PageProps<"/reviews">) {
  await requirePage("/reviews");
  const sp = await searchParams;
  const tab = sp.tab === "replied" ? "replied" : sp.tab === "all" ? "all" : "open";
  const where =
    tab === "open" ? eq(t.googleReviews.replyStatus, "NEEDS_REPLY")
    : tab === "replied" ? sql`${t.googleReviews.replyStatus} <> 'NEEDS_REPLY'` : undefined;

  const [rows, [counts]] = await Promise.all([
    db.query.googleReviews.findMany({
      where, orderBy: [desc(t.googleReviews.reviewDate), desc(t.googleReviews.createdAt)], limit: 300,
      with: { technician: { columns: { name: true } }, repliedBy: { columns: { name: true } } },
    }),
    db.select({
      open: sql<number>`count(*) filter (where ${t.googleReviews.replyStatus} = 'NEEDS_REPLY')::int`,
      replied: sql<number>`count(*) filter (where ${t.googleReviews.replyStatus} <> 'NEEDS_REPLY')::int`,
    }).from(t.googleReviews),
  ]);

  const tabs = [
    { key: "open", label: `Needs reply (${counts.open})` },
    { key: "replied", label: `Replied (${counts.replied})` },
    { key: "all", label: "All" },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Google reviews</h1>
        <div className="flex gap-2">
          <a href="https://business.google.com/reviews" target="_blank" rel="noreferrer" className="btn bg-slate-700 hover:bg-slate-800"><ExternalLink size={16} /> Open Google</a>
          <Link href="/reviews/new" className="btn"><Plus size={16} /> Add review</Link>
        </div>
      </div>

      {!aiConfigured() && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          AI reply suggestions aren&apos;t switched on yet. The owner needs to add the AI key (ANTHROPIC_API_KEY) in Vercel. You can still write replies yourself.
        </p>
      )}
      <p className="text-sm text-slate-500">
        For now, copy a new review from Google into “Add review”. Once Google approves our API access, new reviews will appear here automatically and replies will post straight to Google.
      </p>

      <div className="flex gap-2">
        {tabs.map((x) => (
          <Link key={x.key} href={`/reviews?tab=${x.key}`}
            className={`rounded-full border px-3 py-1.5 text-sm ${tab === x.key ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 dark:border-slate-700"}`}>
            {x.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">{tab === "open" ? "No reviews waiting for a reply. 🎉" : "Nothing here yet."}</div>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <Link key={r.id} href={`/reviews/${r.id}`} className="card block hover:border-brand-500">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2"><span className="font-medium">{r.reviewerName}</span> <Stars n={r.rating} size={14} /></p>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{r.comment || <i>No text, stars only</i>}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {fmtDate(r.reviewDate)}{r.technician && ` · Technician: ${r.technician.name}`}
                    {r.repliedBy && r.repliedAt && ` · Replied by ${r.repliedBy.name}, ${r.repliedAt.toLocaleDateString("en-US", { timeZone: "America/New_York" })}`}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${r.replyStatus === "NEEDS_REPLY" ? (r.rating <= 3 ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300") : "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"}`}>
                  {r.replyStatus === "NEEDS_REPLY" ? (r.rating <= 3 ? "Reply soon" : "Needs reply") : "Replied"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
