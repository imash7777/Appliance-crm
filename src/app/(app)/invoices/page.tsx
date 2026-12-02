import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Invoices" };

export default async function Page() {
  await requirePage("/invoices");
  return <ComingSoon href="/invoices" />;
}
