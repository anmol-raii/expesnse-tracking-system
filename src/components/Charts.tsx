import React, { useState } from 'react';
import { formatCategoryLabel, formatCurrency, formatMonthShort } from '../pipeline/formatters';
import {
  BoxplotStat,
  CategoryTotal,
  CurrencyCode,
  DayOfWeekStat,
  ForecastResult,
  HeatmapData,
  ModelEvaluation,
  MonthlyTotal,
} from '../pipeline/types';

const PALETTE = [
  '#0f766e', // deep teal
  '#0284c7', // sky blue
  '#334155', // dark slate
  '#d97706', // amber
  '#4f46e5', // indigo
  '#be123c', // crimson
  '#059669', // emerald
  '#64748b', // cool gray
];

export const CategoryBarAndDonut: React.FC<{
  categories: CategoryTotal[];
  currency: CurrencyCode;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
}> = ({ categories, currency, selectedCategory, onSelectCategory }) => {
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const maxTotal = Math.max(1, ...categories.map((c) => c.total));
  const totalSum = categories.reduce((a, b) => a + b.total, 0) || 1;

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let cumulativeRatio = 0;
  const slices = categories.map((cat, idx) => {
    const ratio = cat.total / totalSum;
    const strokeDasharray = `${ratio * circumference} ${circumference}`;
    const strokeDashoffset = -cumulativeRatio * circumference;
    cumulativeRatio += ratio;
    return {
      ...cat,
      color: PALETTE[idx % PALETTE.length],
      strokeDasharray,
      strokeDashoffset,
    };
  });

  const focusedCat = hoveredCat ?? selectedCategory;
  const activeCat = categories.find((c) => c.category === focusedCat) ?? categories[0] ?? null;

  const handleToggle = (category: string) => {
    onSelectCategory(selectedCategory === category ? null : category);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex items-baseline justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Total Spending by Category</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Click any category bar to cross-filter charts below
            </p>
          </div>
          {selectedCategory ? (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="text-xs font-medium text-teal-800 hover:text-teal-950 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear filter ({formatCategoryLabel(selectedCategory)})
            </button>
          ) : (
            <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">Interactive filter</span>
          )}
        </div>
        <div className="space-y-2">
          {categories.map((cat, idx) => {
            const pct = (cat.total / maxTotal) * 100;
            const isSelected = selectedCategory === cat.category;
            const isDimmed = (selectedCategory && !isSelected) || (hoveredCat && hoveredCat !== cat.category);
            return (
              <button
                key={cat.category}
                type="button"
                onClick={() => handleToggle(cat.category)}
                onMouseEnter={() => setHoveredCat(cat.category)}
                onMouseLeave={() => setHoveredCat(null)}
                aria-pressed={isSelected}
                className={`w-full text-left rounded-lg px-2.5 py-2 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isSelected
                    ? 'bg-teal-50/80 ring-1 ring-teal-600/40'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className={`font-medium ${isSelected ? 'text-teal-900' : 'text-slate-800'}`}>
                    {formatCategoryLabel(cat.category)}
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatCurrency(cat.total, currency)}{' '}
                    <span className="text-slate-400">({cat.sharePercent.toFixed(1)}%)</span>
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.max(2, pct)}%`,
                      backgroundColor: PALETTE[idx % PALETTE.length],
                      opacity: isDimmed && !isSelected ? 0.35 : 1,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-5 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-baseline justify-between mb-4">
          <h3 className="text-base font-semibold text-slate-900">Category Share</h3>
          <span className="text-xs text-slate-500">Click slice to focus</span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
          <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90" role="img" aria-label="Category spending share donut chart">
              {slices.map((s) => {
                const isActive = focusedCat === s.category;
                const isDimmed = focusedCat !== null && !isActive;
                return (
                  <circle
                    key={s.category}
                    cx="90"
                    cy="90"
                    r={radius}
                    fill="transparent"
                    stroke={s.color}
                    strokeWidth={isActive ? 26 : 21}
                    strokeDasharray={s.strokeDasharray}
                    strokeDashoffset={s.strokeDashoffset}
                    className="cursor-pointer transition-all duration-200"
                    opacity={isDimmed ? 0.35 : 1}
                    onClick={() => handleToggle(s.category)}
                    onMouseEnter={() => setHoveredCat(s.category)}
                    onMouseLeave={() => setHoveredCat(null)}
                  />
                );
              })}
            </svg>
            {activeCat && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
                  {formatCategoryLabel(activeCat.category)}
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {activeCat.sharePercent.toFixed(1)}%
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-500">
                  {formatCurrency(activeCat.total, currency, true)}
                </span>
              </div>
            )}
          </div>

          <div className="w-full space-y-1">
            {slices.slice(0, 8).map((s) => {
              const isSelected = selectedCategory === s.category;
              return (
                <button
                  key={s.category}
                  type="button"
                  onClick={() => handleToggle(s.category)}
                  onMouseEnter={() => setHoveredCat(s.category)}
                  onMouseLeave={() => setHoveredCat(null)}
                  className={`w-full flex items-center justify-between text-xs py-1.5 px-2 rounded-md cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-teal-50 text-teal-900 font-medium'
                      : hoveredCat === s.category
                        ? 'bg-slate-100'
                        : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: s.color }}
                      aria-hidden="true"
                    />
                    <span className="text-slate-700 truncate">{formatCategoryLabel(s.category)}</span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-600 shrink-0 ml-2">
                    {s.sharePercent.toFixed(1)}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const MonthlyTrendChart: React.FC<{
  monthlyTotals: MonthlyTotal[];
  currency: CurrencyCode;
  subtitle?: string;
}> = ({ monthlyTotals, currency, subtitle }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showMovingAvg, setShowMovingAvg] = useState<boolean>(true);

  if (monthlyTotals.length === 0) return null;

  const width = 820;
  const height = 248;
  const padL = 64;
  const padR = 20;
  const padT = 20;
  const padB = 34;

  const vals = monthlyTotals.map((m) => m.total);
  const movingAvg3 = vals.map((_, i) => {
    const start = Math.max(0, i - 2);
    const slice = vals.slice(start, i + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });

  const minVal = Math.max(0, Math.min(...vals) * 0.84);
  const maxVal = Math.max(...vals, minVal + 1) * 1.07;

  const xPos = (i: number) =>
    padL + (monthlyTotals.length === 1 ? (width - padL - padR) / 2 : (i / (monthlyTotals.length - 1)) * (width - padL - padR));
  const yPos = (v: number) => padT + (1 - (v - minVal) / (maxVal - minVal)) * (height - padT - padB);

  const linePath = monthlyTotals
    .map((m, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(m.total).toFixed(1)}`)
    .join(' ');
  const maPath = movingAvg3
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(v).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xPos(monthlyTotals.length - 1).toFixed(1)} ${(height - padB).toFixed(1)} L ${xPos(0).toFixed(1)} ${(height - padB).toFixed(1)} Z`;

  const activeIdx = hoverIdx ?? monthlyTotals.length - 1;
  const activePoint = monthlyTotals[activeIdx];
  const tickCount = 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => minVal + ((maxVal - minVal) * i) / tickCount);

  return (
    <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Monthly Total Spending Trend {subtitle ? `(${subtitle})` : ''}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hover across months to inspect chronological spend, MoM, YoY, and 3-month rolling average
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showMovingAvg}
              onChange={(e) => setShowMovingAvg(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
            />
            3-Mo Rolling Avg
          </label>
          {activePoint && (
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5">
              <span className="font-semibold text-slate-900">{activePoint.yearMonth}</span>
              <span aria-hidden="true">·</span>
              <span>{formatCurrency(activePoint.total, currency)}</span>
              {activePoint.momChangePercent !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={activePoint.momChangePercent > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                    MoM {activePoint.momChangePercent >= 0 ? '+' : ''}
                    {activePoint.momChangePercent.toFixed(1)}%
                  </span>
                </>
              )}
              {activePoint.yoyChangePercent !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={activePoint.yoyChangePercent > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                    YoY {activePoint.yoyChangePercent >= 0 ? '+' : ''}
                    {activePoint.yoyChangePercent.toFixed(1)}%
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[600px] h-64" role="img" aria-label="Monthly total spending line chart">
          <defs>
            <linearGradient id="trendTealFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f766e" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tv, i) => {
            const y = yPos(tv);
            return (
              <g key={i}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
                  {formatCurrency(tv, currency, true)}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#trendTealFill)" />
          <path d={linePath} fill="none" stroke="#0f766e" strokeWidth="2.3" />
          {showMovingAvg && (
            <path d={maPath} fill="none" stroke="#0284c7" strokeWidth="1.7" strokeDasharray="5 3" />
          )}

          {hoverIdx !== null && (
            <line
              x1={xPos(hoverIdx)}
              x2={xPos(hoverIdx)}
              y1={padT}
              y2={height - padB}
              stroke="#0f172a"
              strokeOpacity="0.22"
            />
          )}

          {monthlyTotals.map((m, i) => {
            const cx = xPos(i);
            const cy = yPos(m.total);
            const showLabel = i === 0 || i === monthlyTotals.length - 1 || i % Math.max(1, Math.floor(monthlyTotals.length / 7)) === 0;
            const isHovered = hoverIdx === i;
            return (
              <g key={m.yearMonth}>
                {showLabel && (
                  <text x={cx} y={height - 10} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
                    {formatMonthShort(m.yearMonth)}
                  </text>
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5.5 : 2.6}
                  fill={isHovered ? '#0f172a' : '#0f766e'}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <rect
                  x={cx - (width - padL - padR) / Math.max(2, monthlyTotals.length * 2)}
                  y={padT}
                  width={(width - padL - padR) / Math.max(1, monthlyTotals.length)}
                  height={height - padT - padB}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const CategoryMonthHeatmap: React.FC<{
  heatmap: HeatmapData;
  currency: CurrencyCode;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
}> = ({ heatmap, currency, selectedCategory, onSelectCategory }) => {
  const [hoveredCell, setHoveredCell] = useState<{ cat: string; month: string; val: number } | null>(null);
  const { months, categories, values, maxValue } = heatmap;

  if (months.length === 0 || categories.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Category × Month Spending Heatmap</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Seasonal intensity across {months.length} months · Click a row label to filter
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-1">
          {hoveredCell ? (
            <span>
              {formatCategoryLabel(hoveredCell.cat)} · {hoveredCell.month} ·{' '}
              <strong className="text-slate-900">{formatCurrency(hoveredCell.val, currency)}</strong>
            </span>
          ) : (
            <span className="text-slate-400">Hover any cell for exact monthly spend</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="min-w-[720px]">
          <div className="flex items-center mb-1.5 pl-28">
            {months.map((m, idx) => (
              <div key={m} className="flex-1 text-center text-[9px] font-mono text-slate-400">
                {idx % 3 === 0 || idx === months.length - 1 ? formatMonthShort(m).replace(" '", "'") : ''}
              </div>
            ))}
          </div>

          <div className="space-y-1">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat;
              const isDimmed = selectedCategory !== null && !isSelected;
              return (
                <div
                  key={cat}
                  className={`flex items-center gap-2 transition-opacity ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCategory(isSelected ? null : cat)}
                    className={`w-26 shrink-0 text-xs truncate text-right pr-2 cursor-pointer transition-colors ${
                      isSelected ? 'font-semibold text-teal-800' : 'font-medium text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {formatCategoryLabel(cat)}
                  </button>
                  <div className="flex-1 flex gap-0.5">
                    {months.map((m) => {
                      const val = values[cat]?.[m] ?? 0;
                      const intensity = maxValue > 0 ? val / maxValue : 0;
                      const alpha = val === 0 ? 0.04 : 0.12 + intensity * 0.86;
                      return (
                        <div
                          key={`${cat}-${m}`}
                          onMouseEnter={() => setHoveredCell({ cat, month: m, val })}
                          onMouseLeave={() => setHoveredCell(null)}
                          className="flex-1 h-5.5 rounded-[2px] cursor-crosshair transition-transform hover:scale-110 hover:ring-1 hover:ring-slate-900/40"
                          style={{
                            backgroundColor: val === 0 ? '#f1f5f9' : `rgba(15, 118, 110, ${alpha.toFixed(2)})`,
                          }}
                          title={`${formatCategoryLabel(cat)} (${m}): ${formatCurrency(val, currency)}`}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2 mt-3 text-[10px] font-mono text-slate-400">
            <span>Low</span>
            {[0.12, 0.32, 0.55, 0.78, 0.96].map((op) => (
              <span
                key={op}
                className="w-3.5 h-2.5 rounded-[2px] inline-block"
                style={{ backgroundColor: `rgba(15, 118, 110, ${op})` }}
              />
            ))}
            <span>Peak ({formatCurrency(maxValue, currency, true)})</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const DayOfWeekAndBoxplots: React.FC<{
  dayOfWeekStats: DayOfWeekStat[];
  boxplots: BoxplotStat[];
  currency: CurrencyCode;
}> = ({ dayOfWeekStats, boxplots, currency }) => {
  const [hoveredBox, setHoveredBox] = useState<BoxplotStat | null>(null);
  const [hoveredDow, setHoveredDow] = useState<DayOfWeekStat | null>(null);

  const maxDow = Math.max(1, ...dayOfWeekStats.map((d) => d.total));
  const globalMaxBox = Math.max(1, ...boxplots.map((b) => Math.min(b.max, b.upperFence * 1.15)));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-baseline justify-between mb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Day-of-Week Pattern</h3>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5 h-4">
              {hoveredDow
                ? `${hoveredDow.dayName}: ${formatCurrency(hoveredDow.total, currency)} (${hoveredDow.count} tx · avg ${formatCurrency(hoveredDow.averageTransaction, currency)})`
                : 'Hover bars for weekday totals & ticket average'}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4 border-b border-slate-200 pb-2">
          {dayOfWeekStats.map((d) => {
            const pct = (d.total / maxDow) * 100;
            const isHovered = hoveredDow?.dayIndex === d.dayIndex;
            return (
              <div
                key={d.dayIndex}
                onMouseEnter={() => setHoveredDow(d)}
                onMouseLeave={() => setHoveredDow(null)}
                className="flex flex-col items-center h-full justify-end cursor-pointer"
              >
                <span className="text-[10px] font-mono tabular-nums text-slate-600 mb-1">
                  {formatCurrency(d.total, currency, true)}
                </span>
                <div className="w-full max-w-[34px] bg-slate-100 rounded-t-md h-full flex items-end overflow-hidden">
                  <div
                    className={`w-full rounded-t-md transition-all duration-200 ${
                      isHovered ? 'bg-slate-900' : 'bg-teal-700'
                    }`}
                    style={{ height: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-7 gap-2 mt-2 text-center">
          {dayOfWeekStats.map((d) => (
            <div key={d.dayIndex}>
              <div className="text-xs font-medium text-slate-700">{d.dayName.slice(0, 3)}</div>
              <div className="text-[10px] font-mono tabular-nums text-slate-400">{d.count} tx</div>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Category Distribution (IQR Boxplot)</h3>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5 h-4">
              {hoveredBox
                ? `${formatCategoryLabel(hoveredBox.category)} · Q1 ${formatCurrency(hoveredBox.q1, currency)} · Med ${formatCurrency(hoveredBox.median, currency)} · Q3 ${formatCurrency(hoveredBox.q3, currency)} · Fence ${formatCurrency(hoveredBox.upperFence, currency)}`
                : 'Hover any distribution row to inspect Min / Q1 / Median / Q3 / Upper Fence'}
            </p>
          </div>
        </div>
        <div className="space-y-2.5">
          {boxplots.map((b) => {
            const leftMin = (b.min / globalMaxBox) * 100;
            const leftQ1 = (b.q1 / globalMaxBox) * 100;
            const leftMed = (b.median / globalMaxBox) * 100;
            const leftQ3 = (b.q3 / globalMaxBox) * 100;
            const leftMax = (Math.min(b.max, b.upperFence * 1.15) / globalMaxBox) * 100;
            const isHovered = hoveredBox?.category === b.category;

            return (
              <div
                key={b.category}
                onMouseEnter={() => setHoveredBox(b)}
                onMouseLeave={() => setHoveredBox(null)}
                className={`grid grid-cols-12 items-center gap-3 text-xs px-2 py-1 -mx-2 rounded-md transition-colors cursor-crosshair ${
                  isHovered ? 'bg-slate-50' : ''
                }`}
              >
                <div className="col-span-3 font-medium text-slate-800 truncate">
                  {formatCategoryLabel(b.category)}
                </div>
                <div className="col-span-6 relative h-5 flex items-center">
                  <div className="w-full h-px bg-slate-200" />
                  <div
                    className="absolute h-0.5 bg-slate-400"
                    style={{ left: `${leftMin}%`, width: `${Math.max(1, leftMax - leftMin)}%` }}
                  />
                  <div
                    className={`absolute h-3.5 rounded-[2px] border transition-colors ${
                      isHovered
                        ? 'bg-teal-700/30 border-teal-800'
                        : 'bg-teal-700/18 border-teal-700'
                    }`}
                    style={{ left: `${leftQ1}%`, width: `${Math.max(1.5, leftQ3 - leftQ1)}%` }}
                  />
                  <div
                    className="absolute h-4 w-0.5 bg-slate-900"
                    style={{ left: `${leftMed}%` }}
                  />
                </div>
                <div className="col-span-3 text-right font-mono tabular-nums text-slate-600">
                  Med {formatCurrency(b.median, currency, true)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const ForecastComparisonChart: React.FC<{
  forecast: ForecastResult;
  visibleModels: Record<ModelEvaluation['modelId'], boolean>;
  currency: CurrencyCode;
}> = ({ forecast, visibleModels, currency }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const bestModel = forecast.models.find((m) => m.modelId === forecast.bestModelId) ?? forecast.models[0];
  const allMonthLabels = [
    ...forecast.allMonths,
    ...(bestModel ? bestModel.futureForecasts.map((f) => f.yearMonth) : []),
  ];

  if (allMonthLabels.length === 0) return null;

  const width = 860;
  const height = 300;
  const padL = 66;
  const padR = 28;
  const padT = 24;
  const padB = 38;

  const allValues: number[] = forecast.actualSeries.map((a) => a.actual);
  for (const m of forecast.models) {
    if (!visibleModels[m.modelId]) continue;
    for (const p of m.testPredictions) allValues.push(p.predicted);
    for (const f of m.futureForecasts) {
      allValues.push(f.upper95 ?? f.predicted);
      allValues.push(Math.max(0, f.lower95 ?? f.predicted));
    }
  }

  const minVal = Math.max(0, Math.min(...allValues) * 0.85);
  const maxVal = Math.max(...allValues, minVal + 1) * 1.06;

  const xPos = (i: number) =>
    padL + (allMonthLabels.length <= 1 ? 0 : (i / (allMonthLabels.length - 1)) * (width - padL - padR));
  const yPos = (v: number) => padT + (1 - (v - minVal) / (maxVal - minVal)) * (height - padT - padB);

  const actualPath = forecast.actualSeries
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(pt.actual).toFixed(1)}`)
    .join(' ');

  const splitX = xPos(forecast.splitIndex);
  const futureStartX = xPos(forecast.allMonths.length - 1);

  const modelColors: Record<ModelEvaluation['modelId'], string> = {
    naive_ma: '#94a3b8',
    linear_regression: '#0284c7',
    holt_winters: '#0f766e',
  };

  const yTicks = Array.from({ length: 5 }, (_, i) => minVal + ((maxVal - minVal) * i) / 4);

  const ciPolygonPoints = (() => {
    if (!bestModel || bestModel.futureForecasts.length === 0) return '';
    const lastActualIdx = forecast.actualSeries.length - 1;
    const lastActualVal = forecast.actualSeries[lastActualIdx]?.actual ?? 0;
    const upperPts = [
      `${xPos(lastActualIdx).toFixed(1)},${yPos(lastActualVal).toFixed(1)}`,
      ...bestModel.futureForecasts.map((f, idx) =>
        `${xPos(forecast.allMonths.length + idx).toFixed(1)},${yPos(f.upper95 ?? f.predicted).toFixed(1)}`,
      ),
    ];
    const lowerPts = [
      ...bestModel.futureForecasts
        .slice()
        .reverse()
        .map((f, revIdx) => {
          const origIdx = bestModel.futureForecasts.length - 1 - revIdx;
          return `${xPos(forecast.allMonths.length + origIdx).toFixed(1)},${yPos(Math.max(0, f.lower95 ?? f.predicted)).toFixed(1)}`;
        }),
      `${xPos(lastActualIdx).toFixed(1)},${yPos(lastActualVal).toFixed(1)}`,
    ];
    return [...upperPts, ...lowerPts].join(' ');
  })();

  const xTickIndices: number[] = [];
  const minPxSpacing = 58;
  const candidateIndices = [
    0,
    ...allMonthLabels.map((_, idx) => idx).filter((idx) => idx > 0 && idx < forecast.splitIndex && idx % 6 === 0),
    forecast.splitIndex,
    allMonthLabels.length - 1,
  ];
  for (const idx of candidateIndices) {
    const px = xPos(idx);
    if (xTickIndices.every((existing) => Math.abs(xPos(existing) - px) >= minPxSpacing)) {
      xTickIndices.push(idx);
    }
  }
  const lastIdx = allMonthLabels.length - 1;
  if (xTickIndices[xTickIndices.length - 1] !== lastIdx) {
    while (xTickIndices.length > 0 && Math.abs(xPos(lastIdx) - xPos(xTickIndices[xTickIndices.length - 1])) < minPxSpacing) {
      xTickIndices.pop();
    }
    xTickIndices.push(lastIdx);
  }

  const activeIdx = hoverIdx ?? lastIdx;
  const activeMonth = allMonthLabels[activeIdx];
  const activeActual = activeIdx < forecast.actualSeries.length ? forecast.actualSeries[activeIdx].actual : null;
  const activeModelReadouts = forecast.models
    .filter((m) => visibleModels[m.modelId])
    .map((m) => {
      let pred: number | null = null;
      if (activeIdx >= forecast.splitIndex && activeIdx < forecast.allMonths.length) {
        pred = m.testPredictions[activeIdx - forecast.splitIndex]?.predicted ?? null;
      } else if (activeIdx >= forecast.allMonths.length) {
        pred = m.futureForecasts[activeIdx - forecast.allMonths.length]?.predicted ?? null;
      }
      return { id: m.modelId, label: m.modelName.split(' ')[0], color: modelColors[m.modelId], pred };
    })
    .filter((r) => r.pred !== null);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-900">{activeMonth}</span>
          {activeActual !== null && (
            <span>Actual: {formatCurrency(activeActual, currency)}</span>
          )}
          {activeModelReadouts.map((r) => (
            <span key={r.id} className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color }} aria-hidden="true" />
              <span>
                {r.label}: <strong className="text-slate-900">{formatCurrency(r.pred!, currency)}</strong>
              </span>
            </span>
          ))}
        </div>
        <span className="text-[11px] font-sans text-slate-400">Hover chart columns to compare models</span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[660px] h-72" role="img" aria-label="Actual versus predicted and future spending forecast chart">
          <rect
            x={splitX}
            y={padT}
            width={Math.max(0, futureStartX - splitX)}
            height={height - padT - padB}
            fill="#f1f5f9"
          />
          <rect
            x={futureStartX}
            y={padT}
            width={Math.max(0, width - padR - futureStartX)}
            height={height - padT - padB}
            fill="#ccfbf1"
            fillOpacity="0.35"
          />

          {yTicks.map((tv, i) => {
            const y = yPos(tv);
            return (
              <g key={i}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
                  {formatCurrency(tv, currency, true)}
                </text>
              </g>
            );
          })}

          <line x1={splitX} x2={splitX} y1={padT} y2={height - padB} stroke="#64748b" strokeDasharray="4 4" />
          <text x={splitX + 4} y={padT + 12} className="fill-slate-600 text-[10px] font-medium">
            Test Split
          </text>
          <line x1={futureStartX} x2={futureStartX} y1={padT} y2={height - padB} stroke="#0f766e" strokeDasharray="4 4" />
          <text x={futureStartX + 4} y={padT + 12} className="fill-teal-800 text-[10px] font-medium">
            Forecast
          </text>

          {hoverIdx !== null && (
            <line
              x1={xPos(hoverIdx)}
              x2={xPos(hoverIdx)}
              y1={padT}
              y2={height - padB}
              stroke="#0f172a"
              strokeOpacity="0.25"
            />
          )}

          {ciPolygonPoints && <polygon points={ciPolygonPoints} fill="#0f766e" fillOpacity="0.14" />}
          <path d={actualPath} fill="none" stroke="#0f172a" strokeWidth="2.3" />

          {forecast.models.map((m) => {
            if (!visibleModels[m.modelId]) return null;
            const color = modelColors[m.modelId];

            const testPath = m.testPredictions
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xPos(forecast.splitIndex + idx).toFixed(1)} ${yPos(p.predicted).toFixed(1)}`)
              .join(' ');

            const lastActualVal = forecast.actualSeries[forecast.actualSeries.length - 1]?.actual ?? 0;
            const futurePath = [
              `M ${xPos(forecast.allMonths.length - 1).toFixed(1)} ${yPos(lastActualVal).toFixed(1)}`,
              ...m.futureForecasts.map(
                (f, idx) => `L ${xPos(forecast.allMonths.length + idx).toFixed(1)} ${yPos(f.predicted).toFixed(1)}`,
              ),
            ].join(' ');

            return (
              <g key={m.modelId}>
                <path d={testPath} fill="none" stroke={color} strokeWidth="2" strokeDasharray="5 3" />
                <path d={futurePath} fill="none" stroke={color} strokeWidth="2.4" />
                {m.futureForecasts.map((f, idx) => (
                  <circle
                    key={`${m.modelId}-${f.yearMonth}`}
                    cx={xPos(forecast.allMonths.length + idx)}
                    cy={yPos(f.predicted)}
                    r={hoverIdx === forecast.allMonths.length + idx ? 5 : 3.5}
                    fill={color}
                    stroke="#ffffff"
                    strokeWidth="1.2"
                  />
                ))}
              </g>
            );
          })}

          {xTickIndices.map((idx) => (
            <text
              key={`tick-${idx}`}
              x={xPos(idx)}
              y={height - 12}
              textAnchor={idx === lastIdx ? 'end' : idx === 0 ? 'start' : 'middle'}
              className="fill-slate-500 text-[10px] font-mono"
            >
              {formatMonthShort(allMonthLabels[idx])}
            </text>
          ))}

          {allMonthLabels.map((ym, i) => {
            const colWidth = (width - padL - padR) / Math.max(1, allMonthLabels.length - 1);
            return (
              <rect
                key={`hover-${ym}`}
                x={xPos(i) - colWidth / 2}
                y={padT}
                width={colWidth}
                height={height - padT - padB}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};
