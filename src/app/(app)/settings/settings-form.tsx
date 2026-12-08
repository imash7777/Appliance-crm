"use client";
import { startTransition, useActionState } from "react";
import { saveSettings, type SettingsState } from "./actions";

export function SettingsForm({ companyName, reviewBonus }: { companyName: string; reviewBonus: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, {});
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} className="space-y-4">
      <label className="block text-sm">Company name<input name="companyName" defaultValue={companyName} className="input mt-1" /></label>
      <label className="block text-sm">Bonus per Google review ($)
        <input name="reviewBonus" inputMode="decimal" defaultValue={reviewBonus} className="input mt-1 max-w-40" />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="btn">{pending ? "Saving…" : "Save"}</button>
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state.ok && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
    </form>
  );
}
