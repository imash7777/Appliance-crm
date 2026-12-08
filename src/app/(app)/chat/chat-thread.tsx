"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Loader2, Send, Eye } from "lucide-react";

type Msg = {
  id: string; roomId: string; senderId: string; senderName: string; body: string;
  attachmentId: string | null; createdAt: string;
};

const TZ = "America/New_York";
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric", year: "numeric" });

/** Shrink phone photos before sending */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/heic" || file.type === "image/heif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.8));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}

export function ChatThread({ roomId, title, subtitle, me, canPost, initial }: {
  roomId: string; title: string; subtitle: string; me: string; canPost: boolean; initial: Msg[];
}) {
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [olderDone, setOlderDone] = useState(initial.length < 200);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // keep scrolled to the bottom unless the user scrolled up
  const messagesRef = useRef(messages);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  // Check for new messages every 4 seconds
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const last = messagesRef.current.at(-1)?.createdAt;
      try {
        const res = await fetch(`/api/chat/messages?room=${roomId}${last ? `&after=${encodeURIComponent(last)}` : ""}`, { cache: "no-store" });
        if (res.ok && !stop) {
          const { messages: fresh } = (await res.json()) as { messages: Msg[] };
          if (fresh.length) setMessages((m) => merge(m, fresh));
        }
      } catch {}
    };
    const id = setInterval(tick, 4000);
    return () => { stop = true; clearInterval(id); };
  }, [roomId]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function post(body: string, attachmentId: string | null) {
    const res = await fetch("/api/chat/messages", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room: roomId, body, attachmentId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? "Could not send");
    stick.current = true;
    setMessages((m) => merge(m, [json.message]));
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true); setError(null);
    try { await post(body, null); setText(""); } catch (err) { setError(err instanceof Error ? err.message : "Could not send"); }
    finally { setSending(false); }
  }

  async function sendPhoto(file: File | undefined) {
    if (!file) return;
    setSending(true); setError(null);
    try {
      const fd = new FormData();
      const blob = await shrink(file);
      fd.append("room", roomId);
      fd.append("file", blob, blob.type === "image/jpeg" ? "photo.jpg" : file.name);
      const res = await fetch("/api/chat/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      await post(text.trim(), json.id);
      setText("");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not send photo"); }
    finally { setSending(false); }
  }

  async function loadOlder() {
    const first = messages[0]?.createdAt;
    if (!first) return;
    const res = await fetch(`/api/chat/messages?room=${roomId}&before=${encodeURIComponent(first)}`, { cache: "no-store" });
    if (!res.ok) return;
    const { messages: older } = (await res.json()) as { messages: Msg[] };
    if (older.length < 200) setOlderDone(true);
    stick.current = false;
    setMessages((m) => merge(older, m));
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <Link href="/chat" className="rounded-lg p-1 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800" aria-label="Back to chats"><ArrowLeft size={20} /></Link>
        <div className="min-w-0">
          <p className="truncate font-semibold">{title}</p>
          <p className="truncate text-xs text-slate-500">{subtitle}</p>
        </div>
      </header>

      <div
        ref={listRef}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="flex-1 space-y-1 overflow-y-auto bg-slate-50 px-3 py-4 dark:bg-slate-950"
      >
        {!olderDone && (
          <div className="pb-2 text-center">
            <button onClick={loadOlder} className="rounded-full bg-white px-3 py-1 text-xs text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">Load earlier messages</button>
          </div>
        )}
        {messages.length === 0 && <p className="pt-10 text-center text-sm text-slate-500">No messages yet. Say hello!</p>}
        {messages.map((m, i) => {
          const day = dayOf(m.createdAt);
          const showDay = i === 0 || dayOf(messages[i - 1].createdAt) !== day;
          const mine = m.senderId === me;
          const showName = !mine && (i === 0 || messages[i - 1].senderId !== m.senderId || showDay);
          return (
            <div key={m.id}>
              {showDay && <p className="py-2 text-center text-xs font-medium text-slate-500">{day}</p>}
              <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm ${mine ? "bg-brand-600 text-white" : "bg-white dark:bg-slate-800"}`}>
                  {showName && <p className="mb-0.5 text-xs font-semibold text-brand-600 dark:text-brand-500">{m.senderName}</p>}
                  {m.attachmentId && (
                    <a href={`/api/chat/attachments/${m.attachmentId}`} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/chat/attachments/${m.attachmentId}`} alt="Photo" className="mb-1 max-h-64 rounded-lg" onLoad={() => { const el = listRef.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }} />
                    </a>
                  )}
                  {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                  <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-slate-400"}`}>{timeOf(m.createdAt)}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {canPost ? (
        <form onSubmit={send} className="border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
          <div className="flex items-end gap-2">
            <label className="cursor-pointer rounded-full p-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Send a photo">
              <Camera size={20} />
              <input type="file" accept="image/*" className="hidden" disabled={sending} onChange={(e) => { sendPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
              rows={1}
              maxLength={4000}
              placeholder="Type a message…"
              className="input max-h-32 min-h-[42px] flex-1 resize-none rounded-2xl"
            />
            <button type="submit" disabled={sending || !text.trim()} className="rounded-full bg-brand-600 p-2.5 text-white disabled:opacity-40" aria-label="Send">
              {sending ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
            </button>
          </div>
        </form>
      ) : (
        <p className="flex items-center justify-center gap-2 border-t border-slate-200 bg-white p-3 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <Eye size={16} /> You are viewing this private chat. Only the two people in it can write here.
        </p>
      )}
    </>
  );
}

function merge(a: Msg[], b: Msg[]) {
  const seen = new Set(a.map((m) => m.id));
  return [...a, ...b.filter((m) => !seen.has(m.id))].sort((x, y) => x.createdAt.localeCompare(y.createdAt));
}
