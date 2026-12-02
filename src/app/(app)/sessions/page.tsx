import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Sessions" };

export default async function Page() {
  await requirePage("/sessions");
  return <ComingSoon href="/sessions" />;
}
