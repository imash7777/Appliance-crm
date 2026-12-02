import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Customers" };

export default async function Page() {
  await requirePage("/customers");
  return <ComingSoon href="/customers" />;
}
