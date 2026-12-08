// Single-series bar chart (server-rendered SVG). Hover a bar for its value; a table view sits underneath.
type Point = { label: string; sublabel?: string; value: number; display: string };

export function BarChart({ points, title }: { points: Point[]; title: string }) {
  const W = 720, H = 200, padL = 32, padB = 28, padT = 12;
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const niceMax = Math.ceil(max / step) * step;
  const ticks = [0, niceMax / 2, niceMax];
  const slot = (W - padL) / Math.max(1, points.length);
  const barW = Math.max(2, Math.min(40, slot - 2)); // 2px gap between bars
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / niceMax);
  const labelEvery = Math.ceil(points.length / 12);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="w-full overflow-visible">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">{Number.isInteger(t) ? t : t.toFixed(1)}</text>
          </g>
        ))}
        {points.map((p, i) => {
          const x = padL + i * slot + (slot - barW) / 2;
          const top = y(p.value);
          const h = Math.max(0, H - padB - top);
          const r = Math.min(4, barW / 2, h);
          return (
            <g key={p.label + i} className="group">
              <title>{`${p.sublabel ?? p.label}: ${p.display}`}</title>
              {/* bigger invisible hit area */}
              <rect x={padL + i * slot} y={padT} width={slot} height={H - padT - padB} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${H - padB} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${H - padB} Z`}
                  className="fill-brand-600 group-hover:fill-brand-700 dark:fill-brand-500"
                />
              )}
              {i % labelEvery === 0 && (
                <text x={padL + i * slot + slot / 2} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">{p.label}</text>
              )}
            </g>
          );
        })}
      </svg>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-slate-500">Show as table</summary>
        <table className="mt-2 w-full text-sm">
          <tbody>
            {points.map((p, i) => (
              <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                <td className="py-1">{p.sublabel ?? p.label}</td>
                <td className="py-1 text-right tabular-nums">{p.display}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
