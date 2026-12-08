// Team chat rules and queries.
// - TEAM room: everyone can read and write.
// - DIRECT room: only the two people can write. Admins can read every room (to review conversations later).
// - Messages are never deleted.
import "server-only";
import { and, asc, desc, eq, gt, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, t } from "@/db";
import type { CurrentUser } from "./auth";

export const TEAM_ROOM_ID = "team";
export type Room = typeof t.chatRooms.$inferSelect;

export async function ensureTeamRoom(): Promise<Room> {
  await db.insert(t.chatRooms).values({ id: TEAM_ROOM_ID, kind: "TEAM", name: "Team" }).onConflictDoNothing();
  return (await db.query.chatRooms.findFirst({ where: eq(t.chatRooms.id, TEAM_ROOM_ID) }))!;
}

export const isMember = (user: CurrentUser, room: Room) =>
  room.kind === "TEAM" || room.userAId === user.id || room.userBId === user.id;
export const canRead = (user: CurrentUser, room: Room) => isMember(user, room) || user.role === "ADMIN";
export const canPost = (user: CurrentUser, room: Room) => isMember(user, room);

export async function getRoom(id: string) {
  if (id === TEAM_ROOM_ID) return ensureTeamRoom();
  return (await db.query.chatRooms.findFirst({ where: eq(t.chatRooms.id, id) })) ?? null;
}

/** Private room between two people, created the first time it's opened */
export async function getOrCreateDirect(userId: string, otherId: string): Promise<Room> {
  const [a, b] = [userId, otherId].sort();
  await db.insert(t.chatRooms).values({ kind: "DIRECT", userAId: a, userBId: b }).onConflictDoNothing();
  return (await db.query.chatRooms.findFirst({ where: and(eq(t.chatRooms.userAId, a), eq(t.chatRooms.userBId, b)) }))!;
}

export type ChatMessage = {
  id: string; roomId: string; senderId: string; senderName: string; body: string;
  attachmentId: string | null; createdAt: string;
};

export async function loadMessages(roomId: string, opts: { after?: Date; before?: Date; limit?: number } = {}): Promise<ChatMessage[]> {
  const conds: SQL[] = [eq(t.chatMessages.roomId, roomId)];
  if (opts.after) conds.push(gt(t.chatMessages.createdAt, opts.after));
  if (opts.before) conds.push(lt(t.chatMessages.createdAt, opts.before));
  const rows = await db
    .select({
      id: t.chatMessages.id, roomId: t.chatMessages.roomId, senderId: t.chatMessages.senderId, senderName: t.users.name,
      body: t.chatMessages.body, attachmentId: t.chatMessages.attachmentId, createdAt: t.chatMessages.createdAt,
    })
    .from(t.chatMessages)
    .innerJoin(t.users, eq(t.chatMessages.senderId, t.users.id))
    .where(and(...conds))
    // newest first when paging back in history, oldest first when polling for new ones
    .orderBy(opts.after ? asc(t.chatMessages.createdAt) : desc(t.chatMessages.createdAt))
    .limit(opts.limit ?? 200);
  const list = rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  return opts.after ? list : list.reverse();
}

export async function markRead(user: CurrentUser, room: Room) {
  if (!isMember(user, room)) return; // an admin reviewing someone else's chat doesn't change their unread state
  await db.insert(t.chatReads).values({ roomId: room.id, userId: user.id, lastReadAt: new Date() })
    .onConflictDoUpdate({ target: [t.chatReads.roomId, t.chatReads.userId], set: { lastReadAt: new Date() } });
}

/** The user's own conversations (team room + their private chats) with unread counts */
export async function myConversations(user: CurrentUser) {
  await ensureTeamRoom();
  const other = alias(t.users, "other");
  const rows = await db
    .select({
      id: t.chatRooms.id, kind: t.chatRooms.kind, name: t.chatRooms.name, lastMessageAt: t.chatRooms.lastMessageAt,
      otherId: other.id, otherName: other.name, otherRole: other.role,
      unread: sql<number>`(select count(*)::int from ${t.chatMessages} m
        where m.room_id = ${t.chatRooms.id} and m.sender_id <> ${user.id}
        and m.created_at > coalesce((select r.last_read_at from ${t.chatReads} r where r.room_id = ${t.chatRooms.id} and r.user_id = ${user.id}), 'epoch'))`,
      lastBody: sql<string | null>`(select case when m.attachment_id is not null and m.body = '' then '📷 Photo' else m.body end
        from ${t.chatMessages} m where m.room_id = ${t.chatRooms.id} order by m.created_at desc limit 1)`,
    })
    .from(t.chatRooms)
    .leftJoin(other, sql`${other.id} = case when ${t.chatRooms.userAId} = ${user.id} then ${t.chatRooms.userBId} else ${t.chatRooms.userAId} end`)
    .where(or(eq(t.chatRooms.kind, "TEAM"), eq(t.chatRooms.userAId, user.id), eq(t.chatRooms.userBId, user.id)))
    .orderBy(desc(sql`${t.chatRooms.kind} = 'TEAM'`), desc(sql`coalesce(${t.chatRooms.lastMessageAt}, 'epoch')`));
  return rows;
}

export async function unreadTotal(user: CurrentUser) {
  const rows = await myConversations(user);
  return rows.reduce((s, r) => s + r.unread, 0);
}

/** Everyone you can start a private chat with */
export async function chatPeople(user: CurrentUser) {
  return db
    .select({ id: t.users.id, name: t.users.name, role: t.users.role })
    .from(t.users)
    .where(and(ne(t.users.id, user.id), eq(t.users.status, "ACTIVE")))
    .orderBy(asc(t.users.name));
}

/** Admin: every private conversation between other people */
export async function allDirectConversations(admin: CurrentUser) {
  const a = alias(t.users, "a");
  const b = alias(t.users, "b");
  return db
    .select({
      id: t.chatRooms.id, lastMessageAt: t.chatRooms.lastMessageAt, aName: a.name, bName: b.name,
      count: sql<number>`(select count(*)::int from ${t.chatMessages} m where m.room_id = ${t.chatRooms.id})`,
    })
    .from(t.chatRooms)
    .innerJoin(a, eq(t.chatRooms.userAId, a.id))
    .innerJoin(b, eq(t.chatRooms.userBId, b.id))
    .where(and(eq(t.chatRooms.kind, "DIRECT"), ne(t.chatRooms.userAId, admin.id), ne(t.chatRooms.userBId, admin.id),
      sql`${t.chatRooms.lastMessageAt} is not null`))
    .orderBy(desc(t.chatRooms.lastMessageAt));
}

/** Admin search across all chats */
export async function searchMessages(f: { q?: string; userId?: string; from?: string; to?: string }) {
  const a = alias(t.users, "a");
  const b = alias(t.users, "b");
  const conds: SQL[] = [];
  if (f.q) conds.push(sql`${t.chatMessages.body} ilike ${"%" + f.q.replace(/[%_\\]/g, (c) => "\\" + c) + "%"}`);
  if (f.userId) conds.push(or(eq(t.chatMessages.senderId, f.userId), eq(t.chatRooms.userAId, f.userId), eq(t.chatRooms.userBId, f.userId))!);
  if (f.from) conds.push(sql`(${t.chatMessages.createdAt} at time zone 'America/New_York')::date >= ${f.from}::date`);
  if (f.to) conds.push(sql`(${t.chatMessages.createdAt} at time zone 'America/New_York')::date <= ${f.to}::date`);
  return db
    .select({
      id: t.chatMessages.id, roomId: t.chatMessages.roomId, body: t.chatMessages.body, attachmentId: t.chatMessages.attachmentId,
      createdAt: t.chatMessages.createdAt, senderName: t.users.name, kind: t.chatRooms.kind, aName: a.name, bName: b.name,
    })
    .from(t.chatMessages)
    .innerJoin(t.users, eq(t.chatMessages.senderId, t.users.id))
    .innerJoin(t.chatRooms, eq(t.chatMessages.roomId, t.chatRooms.id))
    .leftJoin(a, eq(t.chatRooms.userAId, a.id))
    .leftJoin(b, eq(t.chatRooms.userBId, b.id))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(t.chatMessages.createdAt))
    .limit(300);
}

export async function sendMessage(user: CurrentUser, room: Room, body: string, attachmentId: string | null) {
  const now = new Date();
  const [m] = await db.insert(t.chatMessages).values({ roomId: room.id, senderId: user.id, body, attachmentId, createdAt: now }).returning();
  await db.update(t.chatRooms).set({ lastMessageAt: now }).where(eq(t.chatRooms.id, room.id));
  await markRead(user, room);
  return { ...m, senderName: user.name, createdAt: m.createdAt.toISOString() } satisfies ChatMessage;
}
