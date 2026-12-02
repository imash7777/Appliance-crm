import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Jobs" };

export default async function Page() {
  await requirePage("/jobs");
  return <ComingSoon href="/jobs" />;
}
