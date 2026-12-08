"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  LayoutDashboard, Wrench, Tags, Users, Receipt, CalendarDays, MapPin, Mail, Image as ImageIcon,
  MonitorSmartphone, HardHat, Settings, ClipboardList, Wallet, MessageCircle, Star, Bell, Moon, Sun, Menu, LogOut, PanelLeftClose, PanelLeftOpen, X,
} from "lucide-react";
import type { NavItem, Section } from "@/lib/permissions";
import { logout } from "@/app/login/actions";

const ICONS = {
  LayoutDashboard, Wrench, Tags, Users, Receipt, CalendarDays, MapPin, Mail, Image: ImageIcon,
  MonitorSmartphone, HardHat, Settings, ClipboardList, Wallet, MessageCircle, Star,
} as const;
const SECTIONS: Section[] = ["Overview", "Commerce", "Apps", "System"];

const noop = () => () => {};
function readCollapsed() {
  try { return localStorage.getItem("sidebar") === "collapsed"; } catch { return false; }
}

type ShellUser = { name: string; email: string; roleLabel: string };

export function Shell({ user, nav, children }: { user: ShellUser; nav: NavItem[]; children: React.ReactNode }) {
  const pathname = usePathname();
  // Saved browser preferences, read safely after hydration
  const savedDark = useSyncExternalStore(noop, () => document.documentElement.classList.contains("dark"), () => false);
  const savedCollapsed = useSyncExternalStore(noop, readCollapsed, () => false);
  const [darkChoice, setDark] = useState<boolean | null>(null);
  const [collapsedChoice, setCollapsed] = useState<boolean | null>(null);
  const dark = darkChoice ?? savedDark;
  const collapsed = collapsedChoice ?? savedCollapsed;

  const [mobileOpen, setMobileOpen] = useState(false); // phone drawer
  const [unread, setUnread] = useState(0); // unread chat messages

  // Check for unread chat messages every 20 seconds
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const res = await fetch("/api/chat/unread", { cache: "no-store" });
        if (res.ok && alive) setUnread((await res.json()).total ?? 0);
      } catch {}
    };
    check();
    const id = setInterval(check, 20000);
    return () => { alive = false; clearInterval(id); };
  }, [pathname]);
  const [menuOpen, setMenuOpen] = useState(false);
  // Close the drawer and user menu after navigating
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
    setMenuOpen(false);
  }

  function toggleDark() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("theme", next ? "dark" : "light"); } catch {}
  }
  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("sidebar", next ? "collapsed" : "open"); } catch {}
  }
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const initials = user.name.replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  const sidebar = (compact: boolean) => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center px-3">
        {compact ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/shield.png" alt="Iron Crest" className="mx-auto h-9 w-9 rounded-lg bg-white p-0.5" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/logo.png" alt="Iron Crest Appliance Repair" className="h-12 w-auto rounded-lg bg-white px-2 py-1" />
        )}
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-2">
        {SECTIONS.map((section) => {
          const items = nav.filter((n) => n.section === section);
          if (!items.length) return null;
          return (
            <div key={section} className="mb-4">
              {!compact && <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{section}</p>}
              {items.map((item) => {
                const Icon = ICONS[item.icon as keyof typeof ICONS] ?? LayoutDashboard;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={compact ? item.label : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${active ? "bg-brand-600 text-white" : "hover:bg-slate-800 hover:text-white"} ${compact ? "justify-center" : ""}`}
                  >
                    <span className="relative shrink-0">
                      <Icon size={18} />
                      {item.href === "/chat" && unread > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-slate-900" />}
                    </span>
                    {!compact && <span className="flex-1 truncate">{item.label}</span>}
                    {!compact && item.href === "/chat" && unread > 0 && <span className="rounded-full bg-red-500 px-1.5 text-xs font-semibold text-white">{unread}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-slate-800 p-3">
        <div className={`flex items-center gap-3 ${compact ? "justify-center" : ""}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-white">{initials}</span>
          {!compact && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.roleLabel}</p>
            </div>
          )}
          {!compact && (
            <form action={logout}>
              <button type="submit" title="Log out" className="rounded-lg p-2 hover:bg-slate-800 hover:text-white"><LogOut size={18} /></button>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className={`print:hidden sticky top-0 hidden h-dvh shrink-0 transition-[width] md:block ${collapsed ? "w-[72px]" : "w-64"}`}>
        {sidebar(collapsed)}
      </aside>

      {/* Phone drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72">
            {sidebar(false)}
            <button onClick={() => setMobileOpen(false)} className="absolute right-3 top-3 rounded-lg p-2 text-slate-300 hover:bg-slate-800" aria-label="Close menu"><X size={18} /></button>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="print:hidden sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800" aria-label="Open menu"><Menu size={20} /></button>
          <button onClick={toggleCollapsed} className="hidden rounded-lg p-2 hover:bg-slate-100 md:block dark:hover:bg-slate-800" aria-label="Collapse sidebar">
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
          <div className="flex-1" />
          <button onClick={toggleDark} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Toggle dark mode">
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <Link href="/chat" className="relative rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={unread ? `${unread} unread messages` : "Messages"}>
            <Bell size={20} />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-900" />}
          </Link>
          <div className="relative">
            <button onClick={() => setMenuOpen((o) => !o)} className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{initials}</span>
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-800 dark:bg-slate-900">
                <div className="px-2 py-1.5">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                </div>
                <form action={logout}>
                  <button type="submit" className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"><LogOut size={16} /> Log out</button>
                </form>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
