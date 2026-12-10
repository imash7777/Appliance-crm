"use client";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import { Loader2, UserCheck } from "lucide-react";
import { saveJob, type JobFormState } from "./actions";
import { APPLIANCES } from "@/lib/reports";
import { TIME_WINDOWS } from "@/lib/jobs-shared";
import { AddressInput } from "@/components/address-input";

export type JobDraft = {
  id?: string; customerName: string; phone: string; email: string; street: string; city: string; state: string; zip: string;
  applianceType: string; brand: string; model: string; problem: string; technicianId: string;
  preferredDate: string; timeWindow: string; confirmed: boolean; confirmedVia: string;
  serviceFee: string; notes: string; adminNotes: string;
};

type Found = { customer: { name: string; email: string | null; street: string; city: string; state: string; zip: string } | null; jobs?: { id: string; label: string; title: string; status: string }[] };

export function JobForm({ initial, technicians }: { initial: JobDraft; technicians: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<JobFormState, FormData>(saveJob, {});
  const [v, setV] = useState(initial);
  const [lookup, setLookup] = useState<"idle" | "loading">("idle");
  const [found, setFound] = useState<Found | null>(null);
  const set = (k: keyof JobDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const fe = state.fieldErrors ?? {};
  const err = (k: string) => fe[k] && <p className="mt-1 text-xs text-red-600">{fe[k]}</p>;
  const lbl = "mb-1 block text-sm font-medium";

  // Returning customer? Look them up by phone and fill in their details
  async function findByPhone() {
    if (v.id || v.phone.replace(/\D/g, "").length < 10) return;
    setLookup("loading");
    try {
      const res = await fetch(`/api/customers/lookup?phone=${encodeURIComponent(v.phone)}`);
      const json: Found = await res.json();
      setFound(json);
      if (json.customer) {
        setV((x) => ({
          ...x,
          customerName: x.customerName || json.customer!.name,
          email: x.email || json.customer!.email || "",
          ...(x.street ? {} : { street: json.customer!.street, city: json.customer!.city, state: json.customer!.state, zip: json.customer!.zip }),
        }));
      }
    } catch {} finally { setLookup("idle"); }
  }

  // Opened from the Customers page with a phone number → fill in their details right away
  useEffect(() => {
    if (!initial.phone || initial.id) return;
    const id = setTimeout(findByPhone, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}
      className="space-y-4"
    >
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <div className="card space-y-4">
        <h2 className="font-semibold">Customer</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="phone" className={lbl}>Phone</label>
            <div className="relative">
              <input id="phone" name="phone" required inputMode="tel" value={v.phone} onChange={set("phone")} onBlur={findByPhone} placeholder="(412) 555-0123" className="input" />
              {lookup === "loading" && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />}
            </div>
            {err("phone")}
          </div>
          <div>
            <label htmlFor="customerName" className={lbl}>Name</label>
            <input id="customerName" name="customerName" required value={v.customerName} onChange={set("customerName")} className="input" />
            {err("customerName")}
          </div>
        </div>
        {found?.customer && (
          <div className="rounded-lg bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">
            <p className="flex items-center gap-2 font-medium"><UserCheck size={16} /> Returning customer – details filled in</p>
            {found.jobs && found.jobs.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {found.jobs.map((j) => <li key={j.id}><Link href={`/jobs/${j.id}`} target="_blank" className="underline">{j.label}</Link> · {j.title}</li>)}
              </ul>
            )}
          </div>
        )}
        <div>
          <label htmlFor="street" className={lbl}>Street address</label>
          <AddressInput
            name="street" required value={v.street} placeholder="Start typing: 768 Venango…"
            onChange={(street) => setV((x) => ({ ...x, street }))}
            onPick={(a) => setV((x) => ({ ...x, street: a.street, city: a.city || x.city, state: a.state || x.state, zip: a.zip || x.zip }))}
          />
          {err("street")}
        </div>
        <div className="grid grid-cols-[1fr_80px_110px] gap-3">
          <div>
            <label htmlFor="city" className={lbl}>City</label>
            <input id="city" name="city" required value={v.city} onChange={set("city")} placeholder="Pittsburgh" className="input" />
            {err("city")}
          </div>
          <div>
            <label htmlFor="state" className={lbl}>State</label>
            <input id="state" name="state" required maxLength={2} value={v.state} onChange={(e) => setV((x) => ({ ...x, state: e.target.value.toUpperCase() }))} placeholder="PA" className="input uppercase" />
            {err("state")}
          </div>
          <div>
            <label htmlFor="zip" className={lbl}>ZIP</label>
            <input id="zip" name="zip" required inputMode="numeric" maxLength={10} value={v.zip} onChange={set("zip")} placeholder="15209" className="input" />
            {err("zip")}
          </div>
        </div>
        <div>
          <label htmlFor="email" className={lbl}>Email (optional)</label>
          <input id="email" name="email" type="email" value={v.email} onChange={set("email")} className="input" />
          {err("email")}
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="font-semibold">Appliance & problem</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="applianceType" className={lbl}>Appliance</label>
            <select id="applianceType" name="applianceType" required value={v.applianceType} onChange={set("applianceType")} className="input">
              <option value="">Choose…</option>
              {APPLIANCES.map((a) => <option key={a}>{a}</option>)}
            </select>
            {err("applianceType")}
          </div>
          <div>
            <label htmlFor="brand" className={lbl}>Brand</label>
            <input id="brand" name="brand" value={v.brand} onChange={set("brand")} placeholder="LG, GE, Whirlpool…" className="input" list="brands" />
            <datalist id="brands">{["LG", "GE", "Whirlpool", "Samsung", "KitchenAid", "Kenmore", "Maytag", "Frigidaire", "Bosch", "Electrolux", "Sub-Zero", "Wolf", "Viking", "Thermador", "Miele", "Monogram"].map((b) => <option key={b} value={b} />)}</datalist>
          </div>
          <div>
            <label htmlFor="model" className={lbl}>Model # (optional)</label>
            <input id="model" name="model" value={v.model} onChange={set("model")} className="input" />
          </div>
        </div>
        <div>
          <label htmlFor="problem" className={lbl}>Problem</label>
          <input id="problem" name="problem" required value={v.problem} onChange={set("problem")} placeholder="Not draining, making noise…" className="input" />
          {err("problem")}
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="font-semibold">Appointment</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="preferredDate" className={lbl}>Date</label>
            <input id="preferredDate" name="preferredDate" type="date" required value={v.preferredDate} onChange={set("preferredDate")} className="input" />
            {err("preferredDate")}
          </div>
          <div>
            <label htmlFor="timeWindow" className={lbl}>Time window</label>
            <select id="timeWindow" name="timeWindow" required value={v.timeWindow} onChange={set("timeWindow")} className="input">
              <option value="">Choose…</option>
              {TIME_WINDOWS.map((w) => <option key={w.label}>{w.label}</option>)}
              {v.timeWindow && !TIME_WINDOWS.some((w) => w.label === v.timeWindow) && <option>{v.timeWindow}</option>}
            </select>
            {err("timeWindow")}
          </div>
          <div>
            <label htmlFor="technicianId" className={lbl}>Technician</label>
            <select id="technicianId" name="technicianId" value={v.technicianId} onChange={set("technicianId")} className="input">
              <option value="">Not assigned yet</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            {err("technicianId")}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="confirmed" checked={v.confirmed} onChange={set("confirmed")} className="h-4 w-4" /> Customer confirmed</label>
          {v.confirmed && (
            <select name="confirmedVia" value={v.confirmedVia} onChange={set("confirmedVia")} className="input w-auto">
              <option value="PHONE">by phone</option><option value="SMS">by text</option><option value="EMAIL">by email</option>
            </select>
          )}
        </div>
        {!v.id && (
          <div className="max-w-40">
            <label htmlFor="serviceFee" className={lbl}>Service call fee</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
              <input id="serviceFee" name="serviceFee" inputMode="decimal" value={v.serviceFee} onChange={set("serviceFee")} className="input pl-7" />
            </div>
            {err("serviceFee")}
          </div>
        )}
      </div>

      <div className="card space-y-4">
        <div>
          <label htmlFor="notes" className={lbl}>Notes for the technician</label>
          <textarea id="notes" name="notes" rows={2} value={v.notes} onChange={set("notes")} placeholder="Gate code, dog in yard, call 30 min before…" className="input" />
        </div>
        <div>
          <label htmlFor="adminNotes" className={lbl}>Internal notes (office only)</label>
          <textarea id="adminNotes" name="adminNotes" rows={2} value={v.adminNotes} onChange={set("adminNotes")} className="input" />
        </div>
      </div>

      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{state.error}</p>}
      <button disabled={pending} className="btn w-full py-3 text-base">{pending ? "Saving…" : v.id ? "Save changes" : "Create job"}</button>
    </form>
  );
}
