// CSV download of technician reports (one row per report) for the office.
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listReports } from "@/lib/report-data";
import { isDateStr, sourceLabel, todayStr } from "@/lib/reports";

const cell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheet formulas
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role === "TECHNICIAN") return new NextResponse("Not allowed", { status: 403 });
  const p = req.nextUrl.searchParams;
  const from = isDateStr(p.get("from")) ? p.get("from")! : todayStr();
  const to = isDateStr(p.get("to")) ? p.get("to")! : todayStr();
  const reports = await listReports(user, { from, to, technicianId: p.get("tech") || undefined }, 10000);

  const header = ["Date", "Technician", "Job #", "Appliance", "Problem", "Work done", "Job cost", "Payment", "Parts cost", "Net", "Parts", "Google review", "Notes"];
  const lines = reports.map((r) => [
    r.workDate, r.technician.name, r.jobNumber, r.appliance, r.problem, r.workDone,
    (r.amountCents / 100).toFixed(2), r.paymentMethod ?? "", (r.partsCents / 100).toFixed(2),
    ((r.amountCents - r.partsCents) / 100).toFixed(2),
    r.parts.map((x) => `${x.name} $${(x.costCents / 100).toFixed(2)} (${sourceLabel(x.source, x.sourceOther)})${x.receiptId ? " [photo]" : ""}${x.receiptUrl ? ` [${x.receiptUrl}]` : ""}`).join("; "),
    r.reviewLeft ? "Yes" : "No", r.notes,
  ].map(cell).join(","));

  return new NextResponse("﻿" + [header.join(","), ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="technician-reports-${from}-to-${to}.csv"`,
    },
  });
}
