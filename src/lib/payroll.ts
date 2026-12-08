// Technician pay = (job total − parts) × salary % + Google reviews × review bonus.
// Example: ($1000 − $200) × 40% + 1 × $10 = $330
export type PayInput = { revenue: number; parts: number; reviews: number; commissionBps: number };

export function calcPay(r: PayInput, reviewBonusCents: number) {
  const afterParts = r.revenue - r.parts;
  const commission = Math.round((afterParts * r.commissionBps) / 10000);
  const reviewPay = r.reviews * reviewBonusCents;
  return { afterParts, commission, reviewPay, total: commission + reviewPay };
}

export const pct = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
