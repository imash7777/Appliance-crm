"use client";
import { Printer } from "lucide-react";
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn bg-slate-700 hover:bg-slate-800 print:hidden">
      <Printer size={16} /> Print
    </button>
  );
}
