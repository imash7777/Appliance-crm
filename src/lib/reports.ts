// Shared rules for technician job reports: part sources, money parsing, date periods.
export const PART_SOURCES = ["eBay", "Marcone", "V&V Appliance Parts", "Amazon", "Parts Dr", "Other"] as const;
export const APPLIANCES = [
  "Refrigerator", "Freezer", "Washer", "Dryer", "Dishwasher", "Oven", "Range", "Cooktop", "Stove",
  "Microwave", "Wine Cooler", "Ice Maker", "Other",
] as const;
export const PAYMENT_METHODS = ["CASH", "CARD", "CHECK", "ZELLE", "OTHER"] as const;
export const PAYMENT_LABEL: Record<(typeof PAYMENT_METHODS)[number], string> = {
  CASH: "Cash", CARD: "Card", CHECK: "Check", ZELLE: "Zelle", OTHER: "Other",
};

/** Parts that cost more than this need a receipt photo AND a receipt link (technicians) */
export const RECEIPT_REQUIRED_OVER_CENTS = 5000;

export function isHttpUrl(s: string) {
  try { const u = new URL(s); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}

export const TIMEZONE = "America/New_York";
export const DEFAULT_REVIEW_BONUS_CENTS = 1000;

/** "$250", "250", "34.50", "1,230.50" → cents. Returns null if not a number. */
export function parseMoney(input: unknown): number | null {
  const s = String(input ?? "").replace(/[$,\s]/g, "");
  if (s === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

export const centsToInput = (c: number) => (c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2));

// ---------- Dates (all as YYYY-MM-DD strings in the company time zone) ----------
export function todayStr(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function toDate(s: string) { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); }
function toStr(d: Date) { return d.toISOString().slice(0, 10); }
function addDays(s: string, n: number) { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return toStr(d); }
export const isDateStr = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toDate(s).getTime());

/** Week runs Sunday → Saturday */
export function weekStart(s: string) { return addDays(s, -toDate(s).getUTCDay()); }
export function monthStart(s: string) { return s.slice(0, 8) + "01"; }
function monthEnd(s: string) { const d = toDate(monthStart(s)); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return toStr(d); }

export type PeriodKey = "today" | "yesterday" | "week" | "lastweek" | "month" | "lastmonth" | "year" | "custom";
export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This week" },
  { key: "lastweek", label: "Last week" },
  { key: "month", label: "This month" },
  { key: "lastmonth", label: "Last month" },
  { key: "year", label: "This year" },
  { key: "custom", label: "Custom" },
];

export function resolvePeriod(key: string | undefined, from?: string, to?: string) {
  const today = todayStr();
  switch (key) {
    case "today": return { key: "today" as const, from: today, to: today };
    case "yesterday": { const y = addDays(today, -1); return { key: "yesterday" as const, from: y, to: y }; }
    case "lastweek": { const s = addDays(weekStart(today), -7); return { key: "lastweek" as const, from: s, to: addDays(s, 6) }; }
    case "month": return { key: "month" as const, from: monthStart(today), to: monthEnd(today) };
    case "lastmonth": { const s = monthStart(addDays(monthStart(today), -1)); return { key: "lastmonth" as const, from: s, to: monthEnd(s) }; }
    case "year": return { key: "year" as const, from: today.slice(0, 4) + "-01-01", to: today.slice(0, 4) + "-12-31" };
    case "custom":
      if (isDateStr(from) && isDateStr(to) && from <= to) return { key: "custom" as const, from, to };
      return { key: "week" as const, from: weekStart(today), to: addDays(weekStart(today), 6) };
    default: return { key: "week" as const, from: weekStart(today), to: addDays(weekStart(today), 6) };
  }
}

export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) {
  return toDate(s).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
}

/** Buckets between from and to for the jobs-over-time chart */
export function buckets(from: string, to: string, group: "day" | "week" | "month") {
  const out: string[] = [];
  let cur = group === "day" ? from : group === "week" ? weekStart(from) : monthStart(from);
  while (cur <= to && out.length < 400) {
    out.push(cur);
    if (group === "day") cur = addDays(cur, 1);
    else if (group === "week") cur = addDays(cur, 7);
    else { const d = toDate(cur); d.setUTCMonth(d.getUTCMonth() + 1); cur = toStr(d); }
  }
  return out;
}

export function sourceLabel(source: string, other?: string | null) {
  return source === "Other" && other ? `Other: ${other}` : source;
}
