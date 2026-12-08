"use server";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db, t } from "@/db";
import { audit, requireRole } from "@/lib/auth";

/** "40" or "40%" or "37.5" → basis points (4000). null if not 0–100. */
function parsePercent(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").replace(/[%\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : null;
}

export type TeamState = { error?: string; ok?: string };

const roles = ["ADMIN", "CALL_CENTER", "TECHNICIAN"] as const;

export async function addUser(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const admin = await requireRole("ADMIN");
  const parsed = z.object({
    name: z.string().trim().min(1, "Enter a name").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    phone: z.string().trim().max(30).optional(),
    role: z.enum(roles),
    password: z.string().min(8, "Password must be at least 8 characters").max(200),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const commissionBps = parsePercent(fd.get("commission")) ?? 4000;
  const exists = await db.query.users.findFirst({ where: eq(t.users.email, parsed.data.email) });
  if (exists) return { error: "Someone already uses that email." };
  const [u] = await db.insert(t.users).values({
    name: parsed.data.name, email: parsed.data.email, phone: parsed.data.phone || null, role: parsed.data.role,
    passwordHash: await bcrypt.hash(parsed.data.password, 12), commissionBps,
  }).returning({ id: t.users.id });
  await audit("user.create", { userId: admin.id, entity: "user", entityId: u.id, details: { role: parsed.data.role } });
  revalidatePath("/technicians");
  return { ok: `${parsed.data.name} added. Send them the login email and password.` };
}

export async function updateUser(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id") ?? "");
  const user = await db.query.users.findFirst({ where: eq(t.users.id, id) });
  if (!user) return { error: "User not found." };

  const role = String(fd.get("role") ?? user.role);
  const status = String(fd.get("status") ?? user.status);
  if (!(roles as readonly string[]).includes(role)) return { error: "Bad role." };
  if (!["ACTIVE", "INACTIVE", "SUSPENDED"].includes(status)) return { error: "Bad status." };

  // Never lock out the last active admin
  if (user.role === "ADMIN" && (role !== "ADMIN" || status !== "ACTIVE")) {
    const others = await db.query.users.findFirst({
      where: and(eq(t.users.role, "ADMIN"), eq(t.users.status, "ACTIVE"), ne(t.users.id, id)),
    });
    if (!others) return { error: "You need at least one active admin." };
  }

  const commissionBps = parsePercent(fd.get("commission"));
  if (commissionBps === null) return { error: "Salary % must be a number from 0 to 100." };
  const password = String(fd.get("password") ?? "");
  if (password && password.length < 8) return { error: "New password must be at least 8 characters." };

  await db.update(t.users).set({
    name: String(fd.get("name") ?? user.name).trim() || user.name,
    phone: String(fd.get("phone") ?? "").trim() || null,
    role: role as (typeof roles)[number],
    status: status as "ACTIVE" | "INACTIVE" | "SUSPENDED",
    commissionBps,
    ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}),
  }).where(eq(t.users.id, id));
  // Logging them out everywhere when their password or access changes
  if (password || status !== "ACTIVE") await db.delete(t.sessions).where(eq(t.sessions.userId, id));
  await audit("user.update", { userId: admin.id, entity: "user", entityId: id, details: { role, status, commissionBps, passwordChanged: !!password } });
  revalidatePath("/technicians");
  return { ok: "Saved." };
}
