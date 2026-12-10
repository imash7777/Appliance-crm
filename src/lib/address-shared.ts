// Address helpers used in both the browser and the server
export type AddressParts = { street: string; city: string; state: string; zip: string };

/** "768 Venango Ave, Pittsburgh, PA 15209" → parts (best effort, for older saved addresses) */
export function splitAddress(full: string): AddressParts {
  const m = full.match(/^(.*?),\s*([^,]+),\s*([A-Z]{2})\s*(\d{5}(?:-\d{4})?)?\s*$/i);
  if (m) return { street: m[1].trim(), city: m[2].trim(), state: m[3].toUpperCase(), zip: m[4] ?? "" };
  return { street: full.trim(), city: "", state: "", zip: "" };
}

export const joinAddress = (a: AddressParts) =>
  [a.street.trim(), a.city.trim(), [a.state.trim().toUpperCase(), a.zip.trim()].filter(Boolean).join(" ")].filter(Boolean).join(", ");
