import { asc, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { requirePage } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/permissions";
import { AddUserForm, EditUserForm } from "./team-forms";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  await requirePage("/technicians");
  const people = await db
    .select({
      id: t.users.id, name: t.users.name, email: t.users.email, phone: t.users.phone,
      role: t.users.role, status: t.users.status, lastActiveAt: t.users.lastActiveAt, commissionBps: t.users.commissionBps,
      reports: sql<number>`(select count(*)::int from ${t.jobReports} where ${t.jobReports.technicianId} = ${t.users.id})`,
    })
    .from(t.users)
    .orderBy(asc(t.users.status), asc(t.users.name));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Team</h1>
      <div className="card">
        <h2 className="mb-3 font-semibold">Add a technician or staff member</h2>
        <AddUserForm />
      </div>
      <div className="space-y-2">
        {people.map((p) => (
          <details key={p.id} className="card">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-medium">{p.name}</span>{" "}
                <span className="text-sm text-slate-500">{p.email}</span>
              </span>
              <span className="flex items-center gap-2 text-xs">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">{ROLE_LABEL[p.role]}</span>
                {p.status !== "ACTIVE" && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-800 dark:bg-red-950 dark:text-red-300">{p.status.toLowerCase()}</span>}
                {p.role === "TECHNICIAN" && <span className="text-slate-500">{p.commissionBps / 100}% salary</span>}
                <span className="text-slate-500">{p.reports} reports</span>
                <span className="text-slate-400">{p.lastActiveAt ? `active ${p.lastActiveAt.toLocaleDateString("en-US", { timeZone: "America/New_York" })}` : "never logged in"}</span>
              </span>
            </summary>
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <EditUserForm u={p} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
