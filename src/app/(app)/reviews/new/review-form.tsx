"use client";
import { startTransition, useActionState, useState } from "react";
import { Star } from "lucide-react";
import { addReview, type ReviewState } from "../actions";

export function NewReviewForm({ today, technicians }: { today: string; technicians: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(addReview, {});
  const [rating, setRating] = useState(0);
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}
      className="card space-y-4"
    >
      <input type="hidden" name="rating" value={rating || ""} />
      <div>
        <span className="mb-1 block text-sm font-medium">Stars</span>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i} stars`} className="p-1">
              <Star size={32} className={i <= rating ? "text-amber-500" : "text-slate-300 dark:text-slate-700"} fill="currentColor" />
            </button>
          ))}
        </div>
      </div>
      <label className="block text-sm font-medium">Customer name (as shown on Google)
        <input name="reviewerName" required className="input mt-1" placeholder="Jane S." />
      </label>
      <label className="block text-sm font-medium">Review text (copy and paste from Google)
        <textarea name="comment" rows={5} className="input mt-1" placeholder="Leave empty if they only left stars" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">Review date
          <input type="date" name="reviewDate" required defaultValue={today} className="input mt-1" />
        </label>
        <label className="block text-sm font-medium">Technician (optional)
          <select name="technicianId" defaultValue="" className="input mt-1">
            <option value="">Don&apos;t know</option>
            {technicians.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{state.error}</p>}
      <button disabled={pending || !rating} className="btn w-full py-3">{pending ? "Saving…" : rating ? "Save and get reply ideas" : "Choose the stars first"}</button>
    </form>
  );
}
