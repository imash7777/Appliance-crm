// Single place that says who can open what. Used by the sidebar AND by every page/action on the server.
import type { Role } from "@/db/schema";

export type Section = "Overview" | "Commerce" | "Apps" | "System";

export type NavItem = {
  href: string;
  label: string;
  icon: string; // lucide icon name, mapped in the sidebar
  section: Section;
  roles: Role[];
  step: number; // build-order step that fills this page in (spec section 8)
  built?: boolean; // only finished screens appear in the menu
};

const ALL: Role[] = ["ADMIN", "CALL_CENTER", "TECHNICIAN"];
const OFFICE: Role[] = ["ADMIN", "CALL_CENTER"];
const ADMIN: Role[] = ["ADMIN"];

export const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: "LayoutDashboard", section: "Overview", roles: ALL, step: 1, built: true },
  { href: "/reports", label: "Job reports", icon: "ClipboardList", section: "Overview", roles: ALL, step: 1, built: true },
  { href: "/chat", label: "Chat", icon: "MessageCircle", section: "Overview", roles: ALL, step: 1, built: true },
  { href: "/chat/search", label: "Search chats", icon: "Search", section: "Overview", roles: ADMIN, step: 1 },
  { href: "/reviews", label: "Google reviews", icon: "Star", section: "Overview", roles: OFFICE, step: 1, built: true },
  { href: "/payroll", label: "Payroll", icon: "Wallet", section: "Overview", roles: ADMIN, step: 1, built: true },
  { href: "/jobs", label: "Jobs", icon: "Wrench", section: "Commerce", roles: ALL, step: 3, built: true },
  { href: "/jobs/new", label: "New job", icon: "Plus", section: "Commerce", roles: OFFICE, step: 3 },
  { href: "/services", label: "Repair Services", icon: "Tags", section: "Commerce", roles: OFFICE, step: 2 },
  { href: "/customers", label: "Customers", icon: "Users", section: "Commerce", roles: OFFICE, step: 2, built: true },
  { href: "/invoices", label: "Invoices", icon: "Receipt", section: "Commerce", roles: OFFICE, step: 4 },
  { href: "/schedule", label: "Work Schedule", icon: "CalendarDays", section: "Apps", roles: ALL, step: 5, built: true },
  { href: "/map", label: "Map", icon: "MapPin", section: "Apps", roles: ALL, step: 6, built: true },
  { href: "/mail", label: "Mail", icon: "Mail", section: "Apps", roles: OFFICE, step: 8 },
  { href: "/media", label: "Media", icon: "Image", section: "Apps", roles: OFFICE, step: 9 },
  { href: "/sessions", label: "Sessions", icon: "MonitorSmartphone", section: "Apps", roles: ADMIN, step: 9 },
  { href: "/technicians", label: "Team", icon: "HardHat", section: "System", roles: ADMIN, step: 9, built: true },
  { href: "/settings", label: "Settings", icon: "Settings", section: "System", roles: ADMIN, step: 9, built: true },
];

export function canAccess(role: Role, href: string): boolean {
  const item = NAV.find((n) => n.href === href);
  return item ? item.roles.includes(role) : false;
}

export function navFor(role: Role): NavItem[] {
  return NAV.filter((n) => n.roles.includes(role) && n.built);
}

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  CALL_CENTER: "Call center",
  TECHNICIAN: "Technician",
};
