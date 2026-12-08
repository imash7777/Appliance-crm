"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Users } from "lucide-react";

type Conv = {
  id: string; kind: "TEAM" | "DIRECT"; name: string | null; lastMessageAt: string | null;
  otherId: string | null; otherName: string | null; unread: number; lastBody: string | null;
};
type Person = { id: string; name: string; roleLabel: string };
type Other = { id: string; label: string; count: number; lastMessageAt: string | null };

const when = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString("en-US", sameDay ? { hour: "numeric", minute: "2-digit" } : { month: "numeric", day: "numeric" });
};

const initials = (name: string) => name.replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

export function ConversationList({ activeRoomId, initial, people, others }: {
  activeRoomId: string; initial: Conv[]; people: Person[]; others: Other[];
}) {
  const [convs, setConvs] = useState(initial);

  // Refresh unread counts and last messages every 10 seconds
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/chat/conversations", { cache: "no-store" });
        if (res.ok) setConvs((await res.json()).conversations);
      } catch {}
    }, 10000);
    return () => clearInterval(id);
  }, []);

  const withChat = new Set(convs.filter((c) => c.lastMessageAt).map((c) => c.otherId));
  const newPeople = people.filter((p) => !withChat.has(p.id));
  const row = (active: boolean) =>
    `flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 ${active ? "bg-brand-50 dark:bg-slate-800" : ""}`;

  return (
    <nav className="pb-6">
      {convs.filter((c) => c.kind === "TEAM" || c.lastMessageAt).map((c) => {
        const name = c.kind === "TEAM" ? "Team" : c.otherName ?? "Chat";
        return (
          <Link key={c.id} href={`/chat?room=${c.id}`} className={row(c.id === activeRoomId)}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white ${c.kind === "TEAM" ? "bg-brand-600" : "bg-slate-500"}`}>
              {c.kind === "TEAM" ? <Users size={18} /> : initials(name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className={`truncate ${c.unread ? "font-semibold" : "font-medium"}`}>{name}</span>
                <span className="shrink-0 text-xs text-slate-400">{when(c.lastMessageAt)}</span>
              </span>
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm text-slate-500">{c.lastBody ?? (c.kind === "TEAM" ? "Messages for the whole team" : "")}</span>
                {c.unread > 0 && <span className="shrink-0 rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">{c.unread}</span>}
              </span>
            </span>
          </Link>
        );
      })}

      {newPeople.length > 0 && (
        <>
          <p className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Start a chat</p>
          {newPeople.map((p) => (
            <Link key={p.id} href={`/chat?with=${p.id}`} className={row(false)}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">{initials(p.name)}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{p.name} <span className="text-slate-400">· {p.roleLabel}</span></span>
            </Link>
          ))}
        </>
      )}

      {others.length > 0 && (
        <>
          <p className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">All conversations (admin)</p>
          {others.map((o) => (
            <Link key={o.id} href={`/chat?room=${o.id}`} className={row(o.id === activeRoomId)}>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">{o.label}</span>
                  <span className="shrink-0 text-xs text-slate-400">{when(o.lastMessageAt)}</span>
                </span>
                <span className="text-xs text-slate-500">{o.count} message{o.count === 1 ? "" : "s"}</span>
              </span>
            </Link>
          ))}
        </>
      )}
    </nav>
  );
}
