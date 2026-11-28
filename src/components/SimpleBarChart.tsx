interface ChartDatum {
  label: string;
  value: number;
}

interface SimpleBarChartProps {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  unitLabel?: string;
  emptyMessage?: string;
}

export function SimpleBarChart({
  title,
  subtitle,
  data,
  unitLabel = 'item',
  emptyMessage = 'Belum ada data statistik untuk ditampilkan.',
}: SimpleBarChartProps) {
  const maxValue = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">{title}</h3>
        {subtitle && <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">{subtitle}</p>}
      </div>

      {data.length === 0 ? (
        <div className="py-8 text-center text-sm text-[#475569] dark:text-slate-400">{emptyMessage}</div>
      ) : (
        <div className="space-y-3">
          {data.map((item) => {
            const pct = Math.round((item.value / maxValue) * 100);
            return (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#172554] dark:text-slate-200 truncate pr-3">{item.label}</span>
                  <span className="font-mono tabular-nums text-[#475569] dark:text-slate-400 shrink-0">
                    {item.value} {unitLabel}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(pct, item.value > 0 ? 6 : 0)}%`,
                      backgroundColor: 'var(--brand-secondary, #2563EB)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
