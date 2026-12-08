"use client";
import { startTransition, useActionState, useState } from "react";
import { addUser, updateUser, type TeamState } from "./actions";

const ROLE_OPTIONS = [
  { v: "TECHNICIAN", l: "Technician" },
  { v: "CALL_CENTER", l: "Call center" },
  { v: "ADMIN", l: "Admin" },
];

function submitWith(action: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

function Msg({ s }: { s: TeamState }) {
  if (s.error) return <p className="text-sm text-red-600">{s.error}</p>;
  if (s.ok) return <p className="text-sm text-green-700 dark:text-green-400">{s.ok}</p>;
  return null;
}

export function AddUserForm() {
  const [state, action, pending] = useActionState<TeamState, FormData>(addUser, {});
  const [pw] = useState(() => Math.random().toString(36).slice(2, 6) + "-" + Math.random().toString(36).slice(2, 6));
  return (
    <form onSubmit={submitWith(action)} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Name<input name="name" required className="input mt-1" placeholder="Mehman" /></label>
      <label className="text-sm">Email (their login)<input name="email" type="email" required className="input mt-1" /></label>
      <label className="text-sm">Phone<input name="phone" className="input mt-1" /></label>
      <label className="text-sm">Role
        <select name="role" defaultValue="TECHNICIAN" className="input mt-1">
          {ROLE_OPTIONS.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
        </select>
      </label>
      <label className="text-sm">Salary % (of job total after parts)
        <input name="commission" inputMode="decimal" defaultValue="40" className="input mt-1" />
      </label>
      <label className="text-sm">Password (give this to them)
        <input name="password" required minLength={8} defaultValue={pw} className="input mt-1 font-mono" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="btn">{pending ? "Adding…" : "Add person"}</button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function EditUserForm({ u }: { u: { id: string; name: string; phone: string | null; role: string; status: string; commissionBps: number } }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(updateUser, {});
  return (
    <form onSubmit={submitWith(action)} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={u.id} />
      <label className="text-sm">Name<input name="name" defaultValue={u.name} className="input mt-1" /></label>
      <label className="text-sm">Phone<input name="phone" defaultValue={u.phone ?? ""} className="input mt-1" /></label>
      <label className="text-sm">Role
        <select name="role" defaultValue={u.role} className="input mt-1">
          {ROLE_OPTIONS.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
        </select>
      </label>
      <label className="text-sm">Status
        <select name="status" defaultValue={u.status} className="input mt-1">
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive (can&apos;t log in)</option>
          <option value="SUSPENDED">Suspended (can&apos;t log in)</option>
        </select>
      </label>
      <label className="text-sm">Salary % (of job total after parts)
        <input name="commission" inputMode="decimal" defaultValue={String(u.commissionBps / 100)} className="input mt-1" />
      </label>
      <label className="text-sm">New password (leave empty to keep)
        <input name="password" minLength={8} autoComplete="new-password" className="input mt-1 font-mono" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="btn">{pending ? "Saving…" : "Save"}</button>
        <Msg s={state} />
      </div>
    </form>
  );
}
