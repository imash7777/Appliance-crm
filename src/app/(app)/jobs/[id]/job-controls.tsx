"use client";
import { useRef, useState, useTransition } from "react";
import { Car, Loader2, PenLine, X } from "lucide-react";
import { changeStatus, markOnTheWay, saveSignature } from "../actions";
import { STATUS_LABEL } from "@/lib/format";
import type { JobStatus } from "@/db/schema";

export function StatusSelect({ jobId, status, options }: { jobId: string; status: JobStatus; options: JobStatus[] }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <select
        value={status}
        disabled={pending}
        onChange={(e) => start(async () => { setErr(null); try { await changeStatus(jobId, e.target.value); } catch { setErr("Not allowed"); } })}
        className="input w-auto py-1 text-sm"
        aria-label="Job status"
      >
        {!options.includes(status) && <option value={status}>{STATUS_LABEL[status]}</option>}
        {options.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </select>
      {pending && <Loader2 size={14} className="animate-spin" />}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </span>
  );
}

/** Marks the job "on the way" and opens a ready-to-send text to the customer */
export function OnTheWay({ jobId, phone, techName, company }: { jobId: string; phone: string; techName: string; company: string }) {
  const [open, setOpen] = useState(false);
  const [eta, setEta] = useState("30 minutes");
  const [pending, start] = useTransition();
  const digits = phone.replace(/\D/g, "");
  const text = `Hi! This is ${company}. Your technician ${techName.split(" ")[0]} is on the way and should arrive in about ${eta}.`;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn bg-white text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700">
        <Car size={16} /> On The Way
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Let the customer know</h2>
              <button onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <label className="mb-1 block text-sm font-medium">Estimated arrival</label>
            <select value={eta} onChange={(e) => setEta(e.target.value)} className="input mb-3">
              {["15 minutes", "30 minutes", "45 minutes", "1 hour", "1.5 hours", "2 hours"].map((x) => <option key={x}>{x}</option>)}
            </select>
            <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">{text}</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setOpen(false)} className="btn bg-slate-200 text-slate-900 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100">Cancel</button>
              <a
                href={`sms:${digits}?&body=${encodeURIComponent(text)}`}
                onClick={() => start(async () => { await markOnTheWay(jobId, eta); setOpen(false); })}
                className="btn"
              >
                {pending ? <Loader2 size={16} className="animate-spin" /> : <Car size={16} />} Send text
              </a>
            </div>
            <p className="mt-3 text-xs text-slate-500">Opens your phone&apos;s Messages app with the text ready. Once Quo is connected, this can send automatically.</p>
          </div>
        </div>
      )}
    </>
  );
}

/** Customer signs with a finger on the technician's phone */
export function SignaturePad({ jobId }: { jobId: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const drawn = useRef(false);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) * (e.currentTarget.width / r.width), (e.clientY - r.top) * (e.currentTarget.height / r.height)] as const;
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = "#1d4ed8";
    ctx.beginPath(); ctx.moveTo(...pos(e)); drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext("2d")!; ctx.lineTo(...pos(e)); ctx.stroke(); drawn.current = true;
  };
  const clear = () => { const c = canvas.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); drawn.current = false; };
  const save = () => {
    if (!drawn.current) { setError("Please sign first."); return; }
    start(async () => {
      const res = await saveSignature(jobId, canvas.current!.toDataURL("image/png"));
      if (res.error) setError(res.error); else setOpen(false);
    });
  };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setError(null); drawn.current = false; }} className="btn bg-white text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700">
        <PenLine size={16} /> Signature
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Customer signature</h2>
              <button onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <p className="mb-2 text-sm text-slate-500">Ask the customer to sign below with their finger.</p>
            <canvas
              ref={canvas} width={800} height={300}
              onPointerDown={down} onPointerMove={move} onPointerUp={() => (drawing.current = false)} onPointerLeave={() => (drawing.current = false)}
              className="h-48 w-full touch-none rounded-lg border-2 border-dashed border-slate-300 bg-white dark:border-slate-600"
            />
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-3 flex justify-between gap-2">
              <button onClick={clear} className="btn bg-slate-200 text-slate-900 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100">Clear</button>
              <button onClick={save} disabled={pending} className="btn">{pending && <Loader2 size={16} className="animate-spin" />} Save signature</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
