import { requirePage } from "@/lib/auth";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Media" };

export default async function Page() {
  await requirePage("/media");
  return <ComingSoon href="/media" />;
}
