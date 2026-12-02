import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Mail" };

export default async function Page() {
  await requirePage("/mail");
  return <ComingSoon href="/mail" />;
}
