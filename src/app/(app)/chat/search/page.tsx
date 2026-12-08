import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { searchMessages } from "@/lib/chat";
import { isDateStr } from "@/lib/reports";
import { db, t } from "@/db";
import { asc } from "drizzle-orm";

export const metadata = { title: "Search chats" };

export default async function ChatSearchPage({ searchParams }: PageProps<"/chat/search">) {
  await requirePage("/chat/search");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = str("q"), userId = str("user"), from = str("from"), to = str("to");
  const searched = !!(q || userId || from || to);
  const people = await db.select({ id: t.users.id, name: t.users.name }).from(t.users).orderBy(asc(t.users.name));
  const results = searched
    ? await searchMessages({ q: q || undefined, userId: userId || undefined, from: isDateStr(from) ? from : undefined, to: isDateStr(to) ? to : undefined })
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/chat" className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Back"><ArrowLeft size={20} /></Link>
        <h1 className="text-2xl font-semibold">Search all chats</h1>
      </div>
      <form className="card grid gap-3 sm:grid-cols-2">
        <label className="text-sm sm:col-span-2">Words<input name="q" defaultValue={q} placeholder="e.g. compressor, Mehman, job 0042" className="input mt-1" /></label>
        <label className="text-sm">Person
          <select name="user" defaultValue={userId} className="input mt-1">
            <option value="">Anyone</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">From<input type="date" name="from" defaultValue={from} className="input mt-1" /></label>
          <label className="text-sm">To<input type="date" name="to" defaultValue={to} className="input mt-1" /></label>
        </div>
        <div className="sm:col-span-2"><button className="btn">Search</button></div>
      </form>

      {searched && (
        <div className="card p-0">
          <p className="border-b border-slate-100 p-3 text-sm text-slate-500 dark:border-slate-800">
            {results.length === 300 ? "Showing the newest 300 matches" : `${results.length} message${results.length === 1 ? "" : "s"} found`}
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {results.map((r) => (
              <li key={r.id}>
                <Link href={`/chat?room=${r.roomId}`} className="block p-3 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <p className="text-xs text-slate-500">
                    {r.createdAt.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                    {" · "}{r.kind === "TEAM" ? "Team chat" : `${r.aName} ↔ ${r.bName}`}
                  </p>
                  <p className="text-sm"><b>{r.senderName}:</b> {r.body || (r.attachmentId ? "📷 Photo" : "")}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
