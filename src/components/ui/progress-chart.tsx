type Point = {
  label: string;
  value: number;
};

export function ProgressChart({ points }: { points: Point[] }) {
  if (points.length < 2) {
    return (
      <div className="grid h-64 place-items-center rounded-3xl border border-dashed border-white/10 bg-black/20 px-6 text-center">
        <div>
          <p className="font-medium text-zinc-200">Sem histórico suficiente</p>
          <p className="mt-2 text-sm leading-6 text-zinc-500">Salve pelo menos dois check-ins semanais para visualizar sua progressão.</p>
        </div>
      </div>
    );
  }

  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  // Percentages of the plot, so the line fills the card at any width.
  const coords = points.map((point, index) => ({
    ...point,
    x: (index / (points.length - 1)) * 100,
    y: (1 - (point.value - min) / range) * 100,
  }));
  const path = coords.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");

  return (
    <div className="h-72 rounded-3xl bg-black/20 px-8 pb-10 pt-9">
      <div className="relative h-full text-xs leading-4 text-white/55">
        {/* The stretched SVG draws only lines; dots and text are HTML, so they keep their shape. */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="shapeos-chart-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#b8ff00" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#b8ff00" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((line) => (
            <line key={line} x1="0" x2="100" y1={(line / 3) * 100} y2={(line / 3) * 100} stroke="rgba(255,255,255,.08)" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={`${path} L 100 100 L 0 100 Z`} fill="url(#shapeos-chart-fill)" />
          <path d={path} fill="none" stroke="#b8ff00" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        {coords.map((point) => (
          <span key={point.label}>
            <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#b8ff00] bg-[#0a0a0a]" style={{ left: `${point.x}%`, top: `${point.y}%` }} />
            <span className="absolute top-full mt-3 -translate-x-1/2" style={{ left: `${point.x}%` }}>{point.label}</span>
          </span>
        ))}
        <span className="absolute -top-6 left-0">{max.toFixed(1)} kg</span>
        <span className="absolute bottom-2 left-0">{min.toFixed(1)} kg</span>
      </div>
    </div>
  );
}
