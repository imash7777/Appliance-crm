"use server";
import { redirect } from "next/navigation";
import { and, eq, gt, sql, or } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db, t } from "@/db";
import { audit, clientIp, createSession, destroySession, getCurrentUser } from "@/lib/auth";

const MAX_FAILS = 5;
const WINDOW_MIN = 15;
// Compared against when the email doesn't exist, so the response time doesn't reveal valid emails
const DUMMY_HASH = "$2b$12$qEj64hGexH3N737M12QkyujkGrAyyNKLp1ypfih.BZeBgkNbwk3h.";

export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1).max(200),
  }).safeParse({ email: formData.get("email"), password: formData.get("password") });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: "Enter your email and password.", email };

  // Rate limit: 5 failed tries per email or per IP in 15 minutes
  const ip = await clientIp();
  const since = new Date(Date.now() - WINDOW_MIN * 60 * 1000);
  const [{ fails }] = await db
    .select({ fails: sql<number>`count(*)::int` })
    .from(t.auditLogs)
    .where(and(
      eq(t.auditLogs.action, "login.failed"),
      gt(t.auditLogs.createdAt, since),
      or(eq(t.auditLogs.ipAddress, ip), sql`${t.auditLogs.details}->>'email' = ${parsed.data.email}`),
    ));
  if (fails >= MAX_FAILS) {
    return { error: `Too many failed attempts. Try again in ${WINDOW_MIN} minutes.`, email };
  }

  const user = await db.query.users.findFirst({ where: eq(t.users.email, parsed.data.email) });
  const ok = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    await audit("login.failed", { userId: user?.id, details: { email: parsed.data.email } });
    return { error: "Wrong email or password.", email };
  }
  if (user.status !== "ACTIVE") {
    await audit("login.blocked", { userId: user.id, details: { status: user.status } });
    return { error: "This account is not active. Contact your admin.", email };
  }

  await createSession(user.id);
  await db.update(t.users).set({ lastActiveAt: new Date() }).where(eq(t.users.id, user.id));
  await audit("login", { userId: user.id });
  redirect("/");
}

export async function logout() {
  const user = await getCurrentUser();
  await destroySession();
  if (user) await audit("logout", { userId: user.id });
  redirect("/login");
}
