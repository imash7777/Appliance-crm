// CSV of technician pay for a period (admin only).
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { totalsByTechnician } from "@/lib/report-data";
import { DEFAULT_REVIEW_BONUS_CENTS, isDateStr, todayStr } from "@/lib/reports";
import { getSetting } from "@/lib/settings";
import { calcPay } from "@/lib/payroll";

const d = (c: number) => (c / 100).toFixed(2);
const cell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new NextResponse("Not allowed", { status: 403 });
  const p = req.nextUrl.searchParams;
  const from = isDateStr(p.get("from")) ? p.get("from")! : todayStr();
  const to = isDateStr(p.get("to")) ? p.get("to")! : todayStr();
  const bonus = await getSetting<number>("reports.reviewBonusCents", DEFAULT_REVIEW_BONUS_CENTS);
  const rows = await totalsByTechnician(user, { from, to, technicianId: p.get("tech") || undefined });

  const header = ["Period", "Technician", "Jobs", "Job total", "Parts", "After parts", "Salary %", "Salary", "Reviews", "Review bonus", "Total pay"];
  const lines = rows.map((r) => {
    const x = calcPay(r, bonus);
    return [`${from} to ${to}`, r.name, r.jobs, d(r.revenue), d(r.parts), d(x.afterParts), r.commissionBps / 100, d(x.commission), r.reviews, d(x.reviewPay), d(x.total)].map(cell).join(",");
  });
  return new NextResponse("﻿" + [header.join(","), ...lines].join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="payroll-${from}-to-${to}.csv"` },
  });
}
