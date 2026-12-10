"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import type { AddressParts } from "@/lib/address-shared";

type Suggestion = { id: string; text: string; lat?: number; lng?: number; parts?: AddressParts };

/** Street box that shows full addresses while you type. Picking one fills street, city, state, ZIP and the map position. */
export function AddressInput({ name, value, onChange, onPick, required, placeholder }: {
  name: string; value: string; onChange: (v: string) => void; onPick: (parts: AddressParts) => void; required?: boolean; placeholder?: string;
}) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const session = useRef(crypto.randomUUID());
  const typed = useRef(false); // only search after the user types, not when the form is pre-filled
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = value.trim();
    if (!typed.current || q.length < 3) return;
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/address/suggest?q=${encodeURIComponent(q)}&session=${session.current}`, { signal: ctrl.signal });
        const json = (await res.json()) as { suggestions: Suggestion[] };
        setItems(json.suggestions ?? []);
        setOpen(true);
        setActive(-1);
      } catch {} finally { setLoading(false); }
    }, 250);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [value]);

  // Close the list when tapping elsewhere
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function pick(s: Suggestion) {
    typed.current = false;
    setOpen(false);
    setItems([]);
    if (s.parts) { onChange(s.parts.street); onPick(s.parts); } else onChange(s.text);
    if (s.lat != null && s.lng != null) { setCoords({ lat: s.lat, lng: s.lng }); }
    else {
      // Google: ask for the full address and map position of the picked place
      try {
        const res = await fetch(`/api/address/details?id=${encodeURIComponent(s.id)}&session=${session.current}`);
        const { address } = (await res.json()) as { address: Suggestion | null };
        if (address) {
          if (address.parts) { onChange(address.parts.street); onPick(address.parts); } else onChange(address.text);
          if (address.lat != null && address.lng != null) setCoords({ lat: address.lat, lng: address.lng });
        }
      } catch {}
    }
    session.current = crypto.randomUUID();
  }

  return (
    <div ref={box} className="relative">
      <div className="relative">
        <input
          id={name} name={name} required={required} autoComplete="off" value={value} placeholder={placeholder}
          onChange={(e) => { typed.current = true; setCoords(null); onChange(e.target.value); }}
          onFocus={() => items.length && setOpen(true)}
          onKeyDown={(e) => {
            if (!open || !items.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(items[active]); }
            else if (e.key === "Escape") setOpen(false);
          }}
          className="input pr-8"
          role="combobox" aria-expanded={open} aria-controls={`${name}-list`} aria-autocomplete="list"
        />
        {loading && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />}
      </div>
      {coords && <><input type="hidden" name="lat" value={coords.lat} /><input type="hidden" name="lng" value={coords.lng} /></>}
      {open && items.length > 0 && (
        <ul id={`${name}-list`} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {items.map((s, i) => (
            <li key={s.id + i} role="option" aria-selected={i === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)}
                className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm ${i === active ? "bg-brand-50 dark:bg-slate-800" : "hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" /> {s.text}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && !loading && items.length === 0 && value.trim().length >= 3 && (
        <p className="absolute z-30 mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow dark:border-slate-700 dark:bg-slate-900">No matches – keep typing the full address.</p>
      )}
    </div>
  );
}
