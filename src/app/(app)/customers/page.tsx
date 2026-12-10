import Link from "next/link";
import { desc, eq, ilike, or, sql } from "drizzle-orm";
import { Plus } from "lucide-react";
import { db, t } from "@/db";
import { requirePage } from "@/lib/auth";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  await requirePage("/customers");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const like = `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
  const digits = q.replace(/\D/g, "");
  const rows = await db
    .select({
      id: t.customers.id, name: t.customers.name, phone: t.customers.phone, email: t.customers.email, address: t.customers.address,
      jobs: sql<number>`count(${t.jobs.id})::int`, lastJob: sql<string | null>`max(${t.jobs.preferredDate})::text`,
    })
    .from(t.customers)
    .leftJoin(t.jobs, eq(t.jobs.customerId, t.customers.id))
    .where(q ? or(ilike(t.customers.name, like), ilike(t.customers.address, like),
      digits.length >= 3 ? sql`regexp_replace(${t.customers.phone}, '\\D', '', 'g') like ${"%" + digits + "%"}` : undefined) : undefined)
    .groupBy(t.customers.id)
    .orderBy(desc(sql`max(${t.jobs.createdAt})`))
    .limit(300);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Customers</h1>
        <Link href="/jobs/new" className="btn"><Plus size={16} /> New job</Link>
      </div>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, phone, address" className="input max-w-sm" />
        <button className="btn">Search</button>
      </form>
      <div className="card overflow-x-auto p-0">
        {rows.length === 0 ? <p className="p-4 text-sm text-slate-500">No customers yet. They are added automatically when you create a job.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-800"><th className="px-4 py-2">Customer</th><th className="px-4 py-2">Phone</th><th className="px-4 py-2">Address</th><th className="px-4 py-2 text-right">Jobs</th><th className="px-4 py-2">Last job</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-2.5"><div className="font-medium">{c.name}</div>{c.email ? <div className="text-xs text-slate-500">{c.email}</div> : <span className="rounded bg-red-50 px-1 text-[10px] text-red-700 dark:bg-red-950 dark:text-red-300">No email</span>}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><a href={`tel:${c.phone.replace(/\D/g, "")}`} className="text-brand-600">{c.phone}</a></td>
                  <td className="max-w-xs truncate px-4 py-2.5 text-slate-600 dark:text-slate-300">{c.address}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{c.jobs}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{c.lastJob ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right"><Link href={`/jobs?q=${encodeURIComponent(c.phone)}`} className="text-xs text-brand-600 hover:underline">Jobs</Link> · <Link href={`/jobs/new?phone=${encodeURIComponent(c.phone)}`} className="text-xs text-brand-600 hover:underline">New job</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
