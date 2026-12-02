import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Work Schedule" };

export default async function Page() {
  await requirePage("/schedule");
  return <ComingSoon href="/schedule" />;
}
