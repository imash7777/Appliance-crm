import { Star } from "lucide-react";
export function Stars({ n, size = 16 }: { n: number; size?: number }) {
  return (
    <span className="inline-flex" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= n ? "text-amber-500" : "text-slate-300 dark:text-slate-700"} fill="currentColor" />
      ))}
    </span>
  );
}
