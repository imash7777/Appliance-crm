import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Repair Services" };

export default async function Page() {
  await requirePage("/services");
  return <ComingSoon href="/services" />;
}
