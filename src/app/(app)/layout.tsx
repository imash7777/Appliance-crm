import { requireUser } from "@/lib/auth";
import { navFor, ROLE_LABEL } from "@/lib/permissions";
import { Shell } from "@/components/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <Shell user={{ name: user.name, email: user.email, roleLabel: ROLE_LABEL[user.role] }} nav={navFor(user.role)}>
      {children}
    </Shell>
  );
}
