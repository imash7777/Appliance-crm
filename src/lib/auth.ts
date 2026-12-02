// Data Access Layer for login state. Every page and server action calls requireUser()/requireRole().
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { db, t } from "@/db";
import type { Role } from "@/db/schema";
import { canAccess } from "./permissions";
import { SESSION_COOKIE, SESSION_DAYS, signSessionToken, verifySessionToken } from "./session-token";

export type CurrentUser = { id: string; name: string; email: string; role: Role };

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function createSession(userId: string) {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const h = await headers();
  const [session] = await db.insert(t.sessions).values({
    userId, expiresAt, ipAddress: await clientIp(), userAgent: h.get("user-agent")?.slice(0, 300),
  }).returning();
  const token = await signSessionToken(session.id, expiresAt);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const sid = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (sid) await db.delete(t.sessions).where(eq(t.sessions.id, sid));
  store.delete(SESSION_COOKIE);
}

/** Current user or null. Checked against the database so logout, suspension and role changes apply at once. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const sid = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!sid) return null;
  const [row] = await db
    .select({ id: t.users.id, name: t.users.name, email: t.users.email, role: t.users.role, status: t.users.status, lastActiveAt: t.users.lastActiveAt })
    .from(t.sessions)
    .innerJoin(t.users, eq(t.sessions.userId, t.users.id))
    .where(and(eq(t.sessions.id, sid), gt(t.sessions.expiresAt, new Date())))
    .limit(1);
  if (!row || row.status !== "ACTIVE") return null;

  // Update "Last Active" at most every 5 minutes
  if (!row.lastActiveAt || Date.now() - row.lastActiveAt.getTime() > 5 * 60 * 1000) {
    await db.update(t.users).set({ lastActiveAt: new Date() }).where(eq(t.users.id, row.id));
  }
  return { id: row.id, name: row.name, email: row.email, role: row.role };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Use at the top of a page: blocks roles that may not open it. */
export async function requirePage(href: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canAccess(user.role, href)) redirect("/forbidden");
  return user;
}

/** Use at the top of a server action. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) throw new Error("Not allowed");
  return user;
}

export async function audit(action: string, opts: { userId?: string | null; entity?: string; entityId?: string; details?: unknown } = {}) {
  await db.insert(t.auditLogs).values({
    action,
    userId: opts.userId ?? null,
    entity: opts.entity,
    entityId: opts.entityId,
    details: opts.details ?? null,
    ipAddress: await clientIp(),
  });
}
