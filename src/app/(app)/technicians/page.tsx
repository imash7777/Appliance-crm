import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Technicians" };

export default async function Page() {
  await requirePage("/technicians");
  return <ComingSoon href="/technicians" />;
}
