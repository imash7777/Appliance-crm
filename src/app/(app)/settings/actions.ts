"use server";
import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { parseMoney } from "@/lib/reports";
import { setSetting } from "@/lib/settings";

export type SettingsState = { error?: string; ok?: string };

export async function saveSettings(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  const admin = await requireRole("ADMIN");
  const bonus = parseMoney(fd.get("reviewBonus"));
  if (bonus === null) return { error: "Review bonus must be a number, like 10" };
  await setSetting("reports.reviewBonusCents", bonus);
  await setSetting("company.name", String(fd.get("companyName") ?? "").trim().slice(0, 100));
  await audit("settings.update", { userId: admin.id });
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}
