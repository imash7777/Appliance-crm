// Address suggestions while typing.
// Uses Google Places when GOOGLE_MAPS_API_KEY is set (most accurate), otherwise the free Photon service (OpenStreetMap data).
import "server-only";

import type { AddressParts } from "./address-shared";
export type { AddressParts } from "./address-shared";
export type AddressSuggestion = { id: string; text: string; lat?: number; lng?: number; parts?: AddressParts };

const PITTSBURGH = { latitude: 40.4406, longitude: -79.9959 };
const STATES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
  "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

export const usingGoogle = () => !!process.env.GOOGLE_MAPS_API_KEY;

export async function suggestAddresses(q: string, session: string): Promise<AddressSuggestion[]> {
  if (process.env.ADDRESS_MOCK === "1") {
    return [
      { id: "m1", text: `${q} Ave, Pittsburgh, PA 15209`, lat: 40.481, lng: -79.954, parts: { street: `${q} Ave`, city: "Pittsburgh", state: "PA", zip: "15209" } },
      { id: "m2", text: `${q} St, Pittsburgh, PA 15226`, lat: 40.394, lng: -80.016, parts: { street: `${q} St`, city: "Pittsburgh", state: "PA", zip: "15226" } },
    ];
  }
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (key) {
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
      body: JSON.stringify({
        input: q, sessionToken: session, includedRegionCodes: ["us"],
        locationBias: { circle: { center: PITTSBURGH, radius: 50000 } },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { suggestions?: { placePrediction?: { placeId: string; text?: { text: string } } }[] };
    return (json.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is { placeId: string; text: { text: string } } => !!p?.text?.text)
      .slice(0, 6)
      .map((p) => ({ id: p.placeId, text: p.text.text.replace(/, USA$/, "") }));
  }

  // Free fallback: Photon (OpenStreetMap)
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=en&lat=${PITTSBURGH.latitude}&lon=${PITTSBURGH.longitude}`;
  const res = await fetch(url, { headers: { "User-Agent": "IronCrestCRM/1.0 (+https://ironscrest.com)" }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) return [];
  type F = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> };
  const json = (await res.json()) as { features?: F[] };
  const seen = new Set<string>();
  const out: AddressSuggestion[] = [];
  for (const f of json.features ?? []) {
    const p = f.properties;
    if (p.countrycode !== "US" || !p.street && !p.name) continue;
    const street = [p.housenumber, p.street ?? p.name].filter(Boolean).join(" ");
    const city = p.city ?? p.town ?? p.village ?? p.district ?? p.county;
    const state = p.state ? STATES[p.state] ?? p.state : "";
    const text = [street, city, [state, p.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    if (seen.has(text)) continue;
    seen.add(text);
    out.push({
      id: `${f.geometry.coordinates.join(",")}`, text, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      parts: { street, city: city ?? "", state, zip: p.postcode ?? "" },
    });
  }
  return out.slice(0, 6);
}

/** Google only: full address + map position for the picked suggestion */
export async function addressDetails(placeId: string, session: string): Promise<AddressSuggestion | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key || !/^[\w-]+$/.test(placeId)) return null;
  const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}?sessionToken=${encodeURIComponent(session)}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "formattedAddress,location,addressComponents" },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;
  type Comp = { longText: string; shortText: string; types: string[] };
  const p = (await res.json()) as { formattedAddress?: string; location?: { latitude: number; longitude: number }; addressComponents?: Comp[] };
  if (!p.formattedAddress) return null;
  const c = (type: string, short = false) => { const x = p.addressComponents?.find((a) => a.types.includes(type)); return x ? (short ? x.shortText : x.longText) : ""; };
  const parts: AddressParts = {
    street: [c("street_number"), c("route", true)].filter(Boolean).join(" ") + (c("subpremise") ? ` #${c("subpremise")}` : ""),
    city: c("locality") || c("sublocality") || c("postal_town") || c("administrative_area_level_3"),
    state: c("administrative_area_level_1", true),
    zip: c("postal_code"),
  };
  return { id: placeId, text: p.formattedAddress.replace(/, USA$/, ""), lat: p.location?.latitude, lng: p.location?.longitude, parts };
}

