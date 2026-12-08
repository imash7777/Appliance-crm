"use client";
import { useEffect, useState, useTransition } from "react";
import { Check, Copy, ExternalLink, Loader2, Sparkles, TriangleAlert } from "lucide-react";
import { checkReply, getSuggestions, markReplied } from "../actions";
import type { Suggestion } from "@/lib/review-ai";

export function ReplyPanel({ reviewId, initialSuggestions, initialReply, replied, autoSuggest, aiReady }: {
  reviewId: string; initialSuggestions: Suggestion[]; initialReply: string; replied: boolean; autoSuggest: boolean; aiReady: boolean;
}) {
  const [suggestions, setSuggestions] = useState(initialSuggestions);
  const [reply, setReply] = useState(initialReply);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(replied);
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();

  const suggest = () => startLoading(async () => {
    setError(null);
    const res = await getSuggestions(reviewId);
    if (res.error) setError(res.error); else setSuggestions(res.suggestions ?? []);
  });

  // First visit after adding a review: get ideas right away
  useEffect(() => {
    if (autoSuggest && aiReady && initialSuggestions.length === 0) suggest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-check the reply for risky content a moment after typing stops
  useEffect(() => {
    if (!reply.trim()) return;
    const id = setTimeout(async () => setWarnings(await checkReply(reviewId, reply)), 500);
    return () => clearTimeout(id);
  }, [reply, reviewId]);

  async function copy() {
    try { await navigator.clipboard.writeText(reply.trim()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }

  const save = () => startSaving(async () => {
    setError(null);
    const res = await markReplied(reviewId, reply);
    if (res.error) setError(res.error); else setSaved(true);
  });

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold"><Sparkles size={18} className="text-brand-600" /> AI reply ideas</h2>
          {aiReady && (
            <button type="button" onClick={suggest} disabled={loading} className="text-sm text-brand-600 hover:underline disabled:opacity-50">
              {suggestions.length ? "New ideas" : "Get ideas"}
            </button>
          )}
        </div>
        {!aiReady && <p className="text-sm text-slate-500">AI isn&apos;t switched on yet (the owner needs to add the AI key in Vercel). Write your reply below.</p>}
        {loading && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Writing 3 replies…</p>}
        {!loading && suggestions.map((s, i) => (
          <button key={i} type="button" onClick={() => { setReply(s.text); setSaved(false); }}
            className={`block w-full rounded-lg border p-3 text-left text-sm hover:border-brand-500 ${reply === s.text ? "border-brand-600 bg-brand-50 dark:bg-slate-800" : "border-slate-200 dark:border-slate-700"}`}>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">{s.style}</span>
            {s.text}
            <span className="mt-2 block text-xs font-medium text-brand-600">{reply === s.text ? "✓ Chosen – edit it below" : "Tap to use this reply"}</span>
          </button>
        ))}
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">Your reply</h2>
        <textarea value={reply} onChange={(e) => { setReply(e.target.value); setSaved(false); }} rows={6} maxLength={4000}
          className="input" placeholder="Choose an idea above or write your own. Always read it before posting." />
        {reply.trim() !== "" && warnings.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {warnings.map((w) => <li key={w} className="flex gap-2"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {w}</li>)}
          </ul>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
          <li>Copy the reply.</li>
          <li>Open Google, find this review and paste the reply there.</li>
          <li>Come back and tap “Mark as replied”.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copy} disabled={!reply.trim()} className="btn bg-slate-700 hover:bg-slate-800">
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy reply"}
          </button>
          <a href="https://business.google.com/reviews" target="_blank" rel="noreferrer" className="btn bg-slate-700 hover:bg-slate-800"><ExternalLink size={16} /> Open Google</a>
          <button type="button" onClick={save} disabled={saving || !reply.trim()} className="btn">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {saved ? "Saved as replied" : "Mark as replied"}
          </button>
        </div>
      </div>
    </div>
  );
}
