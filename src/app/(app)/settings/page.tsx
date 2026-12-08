import { requirePage } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { centsToInput, DEFAULT_REVIEW_BONUS_CENTS } from "@/lib/reports";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePage("/settings");
  const [companyName, bonus] = await Promise.all([
    getSetting<string>("company.name", ""),
    getSetting<number>("reports.reviewBonusCents", DEFAULT_REVIEW_BONUS_CENTS),
  ]);
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="card"><SettingsForm companyName={companyName} reviewBonus={centsToInput(bonus)} /></div>
    </div>
  );
}
