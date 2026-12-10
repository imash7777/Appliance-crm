"use client";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, MapPin as Pin, Navigation, Phone, User, X } from "lucide-react";
import type { Map as LMap, LayerGroup } from "leaflet";
import { STATUS_DOT } from "@/lib/jobs-shared";
import { money, STATUS_COLOR } from "@/lib/format";
import type { JobStatus } from "@/db/schema";

export type MapJob = {
  id: string; label: string; title: string; status: JobStatus; statusLabel: string; lat: number | null; lng: number | null;
  address: string | null; date: string | null; timeWindow: string | null; confirmed: boolean; totalCents: number;
  notes: string | null; customer: string; phone: string; techName: string | null;
};

const PITTSBURGH: [number, number] = [40.4406, -79.9959];
const initials = (n: string | null) => (n ?? "?").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function drawPins(L: typeof import("leaflet"), map: LMap | null, layer: LayerGroup | null, jobs: MapJob[], onSelect: (j: MapJob) => void) {
  if (!map || !layer) return;
  layer.clearLayers();
  const pts: [number, number][] = [];
  for (const j of jobs) {
    const color = STATUS_DOT[j.status];
    const icon = L.divIcon({
      className: "",
      iconSize: [34, 44], iconAnchor: [17, 42],
      html: `<div style="position:relative;width:34px;height:44px">
        <svg viewBox="0 0 24 32" width="34" height="44"><path d="M12 0C5.4 0 0 5.2 0 11.7 0 20.5 12 32 12 32s12-11.5 12-20.3C24 5.2 18.6 0 12 0z" fill="${color}" stroke="white" stroke-width="1.5"/><circle cx="12" cy="11.5" r="4.5" fill="white"/></svg>
        <div style="position:absolute;top:44px;left:50%;transform:translateX(-50%);white-space:nowrap;background:white;border:1px solid #cbd5e1;border-radius:4px;padding:1px 4px;font:600 10px system-ui;color:#0f172a;text-align:center;line-height:1.2">${esc(initials(j.techName))}<br><span style="font-weight:400;color:#475569">${esc(j.timeWindow ?? "")}</span></div>
      </div>`,
    });
    L.marker([j.lat!, j.lng!], { icon, title: j.title }).on("click", () => onSelect(j)).addTo(layer);
    pts.push([j.lat!, j.lng!]);
  }
  if (pts.length === 1) map.setView(pts[0], 13);
  else if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 13 });
}


export function JobsMap({ jobs }: { jobs: MapJob[] }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const [selected, setSelected] = useState<MapJob | null>(null);

  // Create the map once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current || map.current) return;
      map.current = L.map(box.current, { zoomControl: true }).setView(PITTSBURGH, 10);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      drawPins(L, map.current, layer.current, jobs, setSelected);
    })();
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw pins when the jobs change
  useEffect(() => {
    (async () => { if (map.current) drawPins((await import("leaflet")).default, map.current, layer.current, jobs, setSelected); })();
     
  }, [jobs]);

  // The side panel changes the map's width – tell Leaflet to re-measure
  useEffect(() => {
    const id = setTimeout(() => map.current?.invalidateSize(), 50);
    return () => clearTimeout(id);
  }, [selected]);

  return (
    <div className="card relative flex h-[calc(100dvh-14rem)] min-h-[420px] overflow-hidden p-0">
      <div ref={box} className="z-0 h-full flex-1" />
      <div className="pointer-events-none absolute left-14 top-3 z-[400] rounded-full bg-white px-3 py-1 text-sm font-medium shadow dark:bg-slate-900">
        <Pin size={14} className="mr-1 inline text-brand-600" />{jobs.length} job{jobs.length === 1 ? "" : "s"} on map
      </div>
      <div className="absolute bottom-3 left-3 z-[400] hidden rounded-lg bg-white/95 p-2 text-xs shadow sm:block dark:bg-slate-900/95">
        {(["NEW_ORDER", "ASSIGNED", "FOLLOW_UP", "PART_ORDERED", "REPAIR_COMPLETED", "INVOICED", "COMPLETED"] as JobStatus[]).map((s) => (
          <div key={s} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_DOT[s] }} />{s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</div>
        ))}
      </div>

      {selected && (
        <aside className="absolute inset-x-0 bottom-0 z-[500] max-h-[70%] overflow-y-auto border-t border-slate-200 bg-white p-4 shadow-xl sm:static sm:max-h-none sm:w-80 sm:border-l sm:border-t-0 sm:shadow-none dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500">{selected.label}</p>
              <p className="font-semibold">{selected.title}</p>
            </div>
            <button onClick={() => setSelected(null)} aria-label="Close" className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_COLOR[selected.status]}`}>{selected.statusLabel}</span>
            <b className="tabular-nums">{money(selected.totalCents)}</b>
          </div>
          <div className="mt-3 space-y-2 text-sm">
            <p className="font-medium">{selected.customer}</p>
            <p className="flex gap-2"><Pin size={16} className="mt-0.5 shrink-0 text-slate-400" />{selected.address}</p>
            <p className="flex gap-2"><User size={16} className="mt-0.5 shrink-0 text-slate-400" />{selected.techName ?? "Unassigned"}</p>
            <p className="flex gap-2"><Phone size={16} className="mt-0.5 shrink-0 text-slate-400" /><a href={`tel:${selected.phone.replace(/\D/g, "")}`} className="text-brand-600">{selected.phone}</a></p>
            <p className="text-slate-600 dark:text-slate-300">{selected.date ? new Date(selected.date + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }) : ""} · {selected.timeWindow}
              {selected.confirmed && <span className="ml-1 inline-flex items-center gap-1 text-green-700 dark:text-green-400"><CheckCircle2 size={14} /> Confirmed</span>}
            </p>
            {selected.notes && <p className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">{selected.notes}</p>}
          </div>
          <div className="mt-4 grid gap-2">
            <Link href={`/jobs/${selected.id}`} className="btn bg-white text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700">Open job</Link>
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(selected.address ?? "")}`} target="_blank" rel="noreferrer" className="btn"><Navigation size={16} /> Get directions</a>
          </div>
        </aside>
      )}
    </div>
  );
}
