import { NAV } from "@/lib/permissions";

const STEPS: Record<number, string> = {
  2: "Customers and Repair Services",
  3: "Jobs list, job page, status workflow and history",
  4: "Invoices, PDF, signature, email",
  5: "Calendar",
  6: "Map with geocoding and pins",
  8: "Notifications with delay and cancel, SMS",
  9: "Settings, system logs, polish, deploy",
};

export function ComingSoon({ href, children }: { href: string; children?: React.ReactNode }) {
  const item = NAV.find((n) => n.href === href)!;
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">{item.label}</h1>
      {children}
      <div className="card border-dashed text-sm text-slate-500">
        This screen is built in <b>step {item.step}</b> of the build order: {STEPS[item.step]}.
      </div>
    </div>
  );
}
