"use client";
import { startTransition, useActionState, useState } from "react";
import { Camera, FileText, Plus, Trash2, Loader2 } from "lucide-react";
import { saveReport, type SaveState } from "./actions";
import { APPLIANCES, isHttpUrl, PART_SOURCES, PAYMENT_LABEL, PAYMENT_METHODS, parseMoney, RECEIPT_REQUIRED_OVER_CENTS } from "@/lib/reports";

export type PartDraft = {
  key: string;
  name: string;
  cost: string;
  source: (typeof PART_SOURCES)[number];
  sourceOther: string;
  receiptId: string | null;
  receiptType: string | null;
  receiptUrl: string;
};

export type ReportDraft = {
  id?: string;
  jobId?: string;
  technicianId?: string;
  workDate: string;
  jobNumber: string;
  appliance: string;
  problem: string;
  workDone: string;
  amount: string;
  paymentMethod: string;
  reviewLeft: "" | "yes" | "no";
  notes: string;
  parts: PartDraft[];
};

const newPart = (): PartDraft => ({
  key: Math.random().toString(36).slice(2),
  name: "", cost: "", source: "eBay", sourceOther: "", receiptId: null, receiptType: null, receiptUrl: "",
});

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Shrinks a phone photo to ~1600px JPEG so it uploads fast and fits the size limit. */
async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/heic" || file.type === "image/heif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.8));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export function ReportForm({
  initial,
  technicians,
}: {
  initial: ReportDraft;
  technicians?: { id: string; name: string }[]; // shown to office staff only
}) {
  // Technicians: a part over $50 needs a receipt photo AND a receipt link
  const requireReceipts = !technicians;
  const needsReceipt = (p: PartDraft) => requireReceipts && (parseMoney(p.cost) ?? 0) > RECEIPT_REQUIRED_OVER_CENTS;
  const [state, action, pending] = useActionState<SaveState, FormData>(saveReport, {});
  const [parts, setParts] = useState<PartDraft[]>(initial.parts);
  const [amount, setAmount] = useState(initial.amount);
  const [review, setReview] = useState<ReportDraft["reviewLeft"]>(initial.reviewLeft);
  const [payment, setPayment] = useState(initial.paymentMethod);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const fe = state.fieldErrors ?? {};

  const amountCents = parseMoney(amount) ?? 0;
  const partsCents = parts.reduce((s, p) => s + (parseMoney(p.cost) ?? 0), 0);

  const update = (key: string, patch: Partial<PartDraft>) =>
    setParts((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  async function upload(key: string, file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    setUploading(key);
    try {
      const body = new FormData();
      const blob = await shrinkImage(file);
      body.append("file", blob, file.name.replace(/\.\w+$/, "") + (blob.type === "image/jpeg" ? ".jpg" : ""));
      const res = await fetch("/api/receipts", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      update(key, { receiptId: json.id, receiptType: json.mimeType });
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  const label = "mb-1 block text-sm font-medium";
  const err = (k: string) => fe[k] && <p className="mt-1 text-xs text-red-600">{fe[k]}</p>;

  return (
    // Submitting by hand (not <form action>) so React doesn't clear the fields when there's an error
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Things the browser can't check by itself: the tap-to-choose buttons and receipt photos
        const miss: string[] = [];
        if (!payment) miss.push("paymentMethod");
        if (!review) miss.push("reviewLeft");
        for (const p of parts) {
          if (needsReceipt(p) && !p.receiptId) miss.push("receipt:" + p.key);
          if ((needsReceipt(p) && !p.receiptUrl.trim()) || (p.receiptUrl.trim() && !isHttpUrl(p.receiptUrl.trim()))) miss.push("link:" + p.key);
        }
        setMissing(miss);
        if (miss.length) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="space-y-4"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {initial.jobId && <input type="hidden" name="jobId" value={initial.jobId} />}
      <input type="hidden" name="parts" value={JSON.stringify(parts.map((p) => ({ name: p.name, cost: p.cost, source: p.source, sourceOther: p.sourceOther, receiptId: p.receiptId, receiptUrl: p.receiptUrl.trim() })))} />
      <input type="hidden" name="reviewLeft" value={review} />
      <input type="hidden" name="paymentMethod" value={payment} />

      <div className="card space-y-4">
        <h2 className="font-semibold">Job</h2>
        {technicians && (
          <div>
            <label htmlFor="technicianId" className={label}>Technician</label>
            <select id="technicianId" name="technicianId" defaultValue={initial.technicianId ?? ""} className="input">
              <option value="">Choose…</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            {err("technicianId")}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="workDate" className={label}>Date</label>
            <input id="workDate" name="workDate" type="date" required defaultValue={initial.workDate} className="input" />
            {err("workDate")}
          </div>
          <div>
            <label htmlFor="jobNumber" className={label}>Job number</label>
            <input id="jobNumber" name="jobNumber" required placeholder="0042" defaultValue={initial.jobNumber} className="input" />
            {err("jobNumber")}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="appliance" className={label}>Appliance</label>
            <select id="appliance" name="appliance" required defaultValue={initial.appliance} className="input">
              <option value="">Choose…</option>
              {APPLIANCES.map((a) => <option key={a}>{a}</option>)}
            </select>
            {err("appliance")}
          </div>
          <div>
            <label htmlFor="problem" className={label}>Problem</label>
            <input id="problem" name="problem" required placeholder="Not cooling" defaultValue={initial.problem} className="input" />
            {err("problem")}
          </div>
        </div>
        <div>
          <label htmlFor="workDone" className={label}>Work done</label>
          <textarea id="workDone" name="workDone" required rows={3} placeholder="Replaced evaporator fan motor, tested cooling" defaultValue={initial.workDone} className="input" />
          {err("workDone")}
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="font-semibold">Payment</h2>
        <div>
          <label htmlFor="amount" className={label}>Job cost (what the customer paid)</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
            <input id="amount" name="amount" inputMode="decimal" required placeholder="250" value={amount} onChange={(e) => setAmount(e.target.value)} className="input pl-7" />
          </div>
          {err("amount")}
        </div>
        <div>
          <span className={label}>Paid by</span>
          <div className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button key={m} type="button" onClick={() => setPayment(payment === m ? "" : m)}
                className={`rounded-full border px-3 py-1.5 text-sm ${payment === m ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 dark:border-slate-700"}`}>
                {PAYMENT_LABEL[m]}
              </button>
            ))}
          </div>
          {!payment && (missing.includes("paymentMethod") ? <p className="mt-1 text-xs text-red-600">Choose how the customer paid</p> : err("paymentMethod"))}
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Parts</h2>
          <span className="text-sm text-slate-500">{parts.length ? money(partsCents) : "No parts"}</span>
        </div>
        {parts.map((p, i) => (
          <div key={p.key} className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Part {i + 1}</span>
              <button type="button" onClick={() => setParts((ps) => ps.filter((x) => x.key !== p.key))} className="rounded p-1 text-slate-400 hover:text-red-600" aria-label="Remove part">
                <Trash2 size={16} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className={label}>Part name</label>
                <input value={p.name} onChange={(e) => update(p.key, { name: e.target.value })} placeholder="Samsung fan motor" className="input" required />
              </div>
              <div>
                <label className={label}>Cost</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                  <input value={p.cost} onChange={(e) => update(p.key, { cost: e.target.value })} inputMode="decimal" placeholder="34" required className="input pl-7" />
                </div>
              </div>
            </div>
            <div>
              <label className={label}>Where bought</label>
              <div className="flex flex-wrap gap-2">
                {PART_SOURCES.map((s) => (
                  <button key={s} type="button" onClick={() => update(p.key, { source: s })}
                    className={`rounded-full border px-3 py-1.5 text-sm ${p.source === s ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 dark:border-slate-700"}`}>
                    {s}
                  </button>
                ))}
              </div>
              {p.source === "Other" && (
                <input value={p.sourceOther} onChange={(e) => update(p.key, { sourceOther: e.target.value })} placeholder="Store name" required className="input mt-2" />
              )}
            </div>
            <div className="flex items-center gap-3">
              <label className="btn cursor-pointer bg-slate-700 hover:bg-slate-800">
                {uploading === p.key ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                {p.receiptId ? "Change receipt" : "Receipt photo"}
                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => upload(p.key, e.target.files?.[0])} />
              </label>
              {!p.receiptId && needsReceipt(p) && missing.includes("receipt:" + p.key) && (
                <span className="text-xs text-red-600">Receipt photo is required</span>
              )}
              {p.receiptId && (
                <a href={`/api/receipts/${p.receiptId}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-brand-600 underline">
                  {p.receiptType === "application/pdf" ? <FileText size={16} /> : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/receipts/${p.receiptId}`} alt="Receipt" className="h-10 w-10 rounded object-cover" />
                  )}
                  View
                </a>
              )}
            </div>
            <div>
              <label className={label}>
                Receipt link {needsReceipt(p) ? <span className="text-red-600">(required over $50)</span> : <span className="font-normal text-slate-500">(required over $50)</span>}
              </label>
              <input
                type="url"
                inputMode="url"
                value={p.receiptUrl}
                onChange={(e) => update(p.key, { receiptUrl: e.target.value })}
                placeholder="https://www.ebay.com/vod/… or order page link"
                className="input"
              />
              {missing.includes("link:" + p.key) && (
                <p className="mt-1 text-xs text-red-600">
                  {p.receiptUrl.trim() ? "Paste the full link, starting with https://" : "Paste the link to the online order or receipt"}
                </p>
              )}
              {needsReceipt(p) && !missing.length && (!p.receiptId || !p.receiptUrl.trim()) && (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">This part is over $50 – add a receipt photo and the receipt link.</p>
              )}
            </div>
          </div>
        ))}
        {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}
        {err("parts")}
        <button type="button" onClick={() => setParts((ps) => [...ps, newPart()])} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 py-2.5 text-sm font-medium text-brand-600 dark:border-slate-700">
          <Plus size={16} /> Add part
        </button>
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">Google review</h2>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setReview("yes")}
            className={`rounded-lg border-2 py-3 font-semibold ${review === "yes" ? "border-green-600 bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300" : "border-slate-200 dark:border-slate-700"}`}>
            ✓ Review left
          </button>
          <button type="button" onClick={() => setReview("no")}
            className={`rounded-lg border-2 py-3 font-semibold ${review === "no" ? "border-slate-500 bg-slate-100 dark:bg-slate-800" : "border-slate-200 dark:border-slate-700"}`}>
            No review
          </button>
        </div>
        {!review && (missing.includes("reviewLeft") ? <p className="mt-1 text-xs text-red-600">Did the customer leave a Google review?</p> : err("reviewLeft"))}
        <div>
          <label htmlFor="notes" className={label}>Notes (optional – the only field you can skip)</label>
          <textarea id="notes" name="notes" rows={2} defaultValue={initial.notes} className="input" />
        </div>
      </div>

      <div className="card sticky bottom-2 z-10 space-y-3 shadow-lg">
        <div className="grid grid-cols-3 text-center text-sm">
          <div><p className="text-slate-500">Job</p><p className="font-semibold tabular-nums">{money(amountCents)}</p></div>
          <div><p className="text-slate-500">Parts</p><p className="font-semibold tabular-nums">{money(partsCents)}</p></div>
          <div><p className="text-slate-500">Net</p><p className="font-semibold tabular-nums">{money(amountCents - partsCents)}</p></div>
        </div>
        {missing.length > 0 && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">Please fill in everything marked in red.</p>}
        {state.error && missing.length === 0 && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{state.error}</p>}
        <button type="submit" disabled={pending || !!uploading} className="btn w-full py-3 text-base">
          {pending ? "Saving…" : initial.id ? "Save changes" : "Submit report"}
        </button>
      </div>
    </form>
  );
}
