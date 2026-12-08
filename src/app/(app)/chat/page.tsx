import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Search } from "lucide-react";
import { db, t } from "@/db";
import { requirePage } from "@/lib/auth";
import {
  allDirectConversations, canPost, canRead, chatPeople, getOrCreateDirect, getRoom, loadMessages, markRead,
  myConversations, TEAM_ROOM_ID,
} from "@/lib/chat";
import { ROLE_LABEL } from "@/lib/permissions";
import { ChatThread } from "./chat-thread";
import { ConversationList } from "./conversation-list";

export const metadata = { title: "Chat" };

export default async function ChatPage({ searchParams }: PageProps<"/chat">) {
  const user = await requirePage("/chat");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);

  // /chat?with=<person> opens (or creates) the private chat with that person
  const withId = str("with");
  if (withId && withId !== user.id) {
    const other = await db.query.users.findFirst({ where: eq(t.users.id, withId) });
    if (other) redirect(`/chat?room=${(await getOrCreateDirect(user.id, other.id)).id}`);
  }

  const roomParam = str("room");
  const room = (await getRoom(roomParam ?? TEAM_ROOM_ID)) ?? (await getRoom(TEAM_ROOM_ID))!;
  if (!canRead(user, room)) redirect("/chat");

  const [conversations, people, messages, others] = await Promise.all([
    myConversations(user),
    chatPeople(user),
    loadMessages(room.id),
    user.role === "ADMIN" ? allDirectConversations(user) : Promise.resolve([]),
  ]);
  await markRead(user, room);

  // Title of the open chat
  let title = "Team";
  let subtitle = "Everyone in the company";
  if (room.kind === "DIRECT") {
    const ids = [room.userAId, room.userBId].filter(Boolean) as string[];
    const members = await Promise.all(ids.map((id) => db.query.users.findFirst({ where: eq(t.users.id, id), columns: { id: true, name: true, role: true } })));
    const other = members.find((m) => m && m.id !== user.id);
    if (members.some((m) => m?.id === user.id) && other) {
      title = other.name; subtitle = ROLE_LABEL[other.role];
    } else {
      title = members.map((m) => m?.name).join(" ↔ "); subtitle = "Private chat · you are viewing as admin";
    }
  }

  const showThreadOnPhone = !!roomParam || !!withId;

  return (
    <div className="-m-4 flex h-[calc(100dvh-3.5rem)] md:-m-6">
      <aside className={`w-full shrink-0 overflow-y-auto border-r border-slate-200 bg-white md:block md:w-80 dark:border-slate-800 dark:bg-slate-900 ${showThreadOnPhone ? "hidden" : ""}`}>
        <div className="flex items-center justify-between p-4 pb-2">
          <h1 className="text-xl font-semibold">Chat</h1>
          {user.role === "ADMIN" && (
            <Link href="/chat/search" className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800">
              <Search size={16} /> Search all
            </Link>
          )}
        </div>
        <ConversationList
          activeRoomId={room.id}
          initial={conversations.map((c) => ({ ...c, lastMessageAt: c.lastMessageAt?.toISOString() ?? null }))}
          people={people.map((p) => ({ ...p, roleLabel: ROLE_LABEL[p.role] }))}
          others={others.map((o) => ({ id: o.id, label: `${o.aName} ↔ ${o.bName}`, count: o.count, lastMessageAt: o.lastMessageAt?.toISOString() ?? null }))}
        />
      </aside>
      <section className={`min-w-0 flex-1 flex-col ${showThreadOnPhone ? "flex" : "hidden md:flex"}`}>
        <ChatThread
          key={room.id}
          roomId={room.id === TEAM_ROOM_ID ? TEAM_ROOM_ID : room.id}
          title={title}
          subtitle={subtitle}
          me={user.id}
          canPost={canPost(user, room)}
          initial={messages}
        />
      </section>
    </div>
  );
}
