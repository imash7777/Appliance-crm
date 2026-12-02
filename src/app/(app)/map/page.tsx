import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Map" };

export default async function Page() {
  await requirePage("/map");
  return <ComingSoon href="/map" />;
}
