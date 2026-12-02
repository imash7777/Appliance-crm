import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Settings" };

export default async function Page() {
  await requirePage("/settings");
  return <ComingSoon href="/settings" />;
}
