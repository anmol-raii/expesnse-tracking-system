import React from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatCategoryLabel, formatCurrency } from '../pipeline/formatters';
import { AdvisorySummary, CurrencyCode } from '../pipeline/types';

interface BudgetAdvisoryViewProps {
  advisory: AdvisorySummary;
  currency: CurrencyCode;
  bufferMultiplier: number;
  onChangeBufferMultiplier: (val: number) => void;
  onUpdateThreshold: (category: string, value: number | null) => void;
  onApplyPresetThresholds: (preset: 'strict' | 'balanced' | 'p75') => void;
  onResetAllThresholds: () => void;
  onUploadClick?: () => void;
}

export const BudgetAdvisoryView: React.FC<BudgetAdvisoryViewProps> = ({
  advisory,
  currency,
  bufferMultiplier,
  onChangeBufferMultiplier,
  onUpdateThreshold,
  onApplyPresetThresholds,
  onResetAllThresholds,
  onUploadClick,
}) => {
  if (advisory.items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <h2 className="text-base font-semibold text-slate-900">No Category Forecasts Available</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Upload a real expense CSV file with at least 8 months of transactions to compute predictive budget thresholds.
        </p>
        {onUploadClick && (
          <button
            type="button"
            onClick={onUploadClick}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            Upload Expense CSV
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Global Threshold Rule Controls */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              05. Explainable Rule-Based Budget Advisory
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Drag any category slider or apply a preset rule below to stress-test next-month savings targets live
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => onApplyPresetThresholds('strict')}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Strict (Avg &times; 0.95)
              </button>
              <button
                type="button"
                onClick={() => onApplyPresetThresholds('balanced')}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Balanced (Avg &times; 1.10)
              </button>
              <button
                type="button"
                onClick={() => onApplyPresetThresholds('p75')}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                75th Pct Cap
              </button>
            </div>

            <select
              aria-label="Default Rule Multiplier"
              value={String(bufferMultiplier)}
              onChange={(e) => onChangeBufferMultiplier(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="1.0">Avg &times; 1.00</option>
              <option value="1.05">Avg &times; 1.05</option>
              <option value="1.1">Avg &times; 1.10</option>
              <option value="1.15">Avg &times; 1.15</option>
            </select>

            <button
              type="button"
              onClick={onResetAllThresholds}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
          <div>
            <div className="text-xs text-slate-500">Predicted Next Month</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatCurrency(advisory.totalPredictedNextMonth, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Sum of category forecasts</div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Total Budget Ceiling</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatCurrency(advisory.totalThreshold, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Configured monthly allocation</div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Net Variance</div>
            <div
              className={`text-2xl font-semibold font-mono tabular-nums mt-0.5 ${
                advisory.totalDeltaAmount > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {advisory.totalDeltaAmount > 0 ? '+' : ''}
              {formatCurrency(advisory.totalDeltaAmount, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {advisory.totalDeltaAmount > 0 ? 'Projected over budget' : 'Projected savings headroom'}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Overspending Alerts</div>
            <div
              className={`text-2xl font-semibold font-mono tabular-nums mt-0.5 ${
                advisory.overspendingCount > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {advisory.overspendingCount} / {advisory.items.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {advisory.nearLimitCount} near limit · {advisory.withinBudgetCount} nominal
            </div>
          </div>
        </div>
      </div>

      {/* Ranked Overspending Summary */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex items-baseline justify-between gap-3 mb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Ranked Overspending Action Items</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Categories exceeding configured thresholds ordered by potential monthly savings
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
            {advisory.overspendingRanked.length} alert{advisory.overspendingRanked.length === 1 ? '' : 's'}
          </span>
        </div>

        {advisory.overspendingRanked.length === 0 ? (
          <div className="flex items-center gap-3 p-4 bg-emerald-50/50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              All categories are projected within your configured budget thresholds for next month. Drag a slider left below to test stricter savings targets.
            </span>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            {advisory.overspendingRanked.map((item, idx) => (
              <div key={item.category} className="flex flex-wrap items-center justify-between gap-4 p-3.5 bg-white hover:bg-slate-50/70 transition-colors">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      <span className="font-mono text-xs text-slate-400 mr-2">0{idx + 1}</span>
                      {item.message}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      Historical Mean {formatCurrency(item.historicalMean, currency)} · 75th Percentile{' '}
                      {formatCurrency(item.percentile75, currency)}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-sm font-semibold text-red-700">
                    +{formatCurrency(item.deltaAmount, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500">+{item.deltaPercent.toFixed(1)}% over cap</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Budget Matrix with Live Sliders & Bullet Gauges */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Interactive Budget Simulator &amp; Bullet Matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Adjust sliders or type values directly; bullet bar compares predicted spend against the vertical ceiling marker
            </p>
          </div>
          <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Predicted vs. Ceiling</th>
                <th className="py-2.5 px-3 font-medium text-right">Next Month Pred</th>
                <th className="py-2.5 px-3 font-medium text-right">Interactive Threshold ({currency})</th>
                <th className="py-2.5 px-3 font-medium text-right">Variance</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {advisory.items.map((item) => {
                const scaleMax = Math.max(
                  item.predictedNextMonth * 1.4,
                  item.threshold * 1.4,
                  item.percentile75 * 1.8,
                  10,
                );
                const predPct = Math.min(100, (item.predictedNextMonth / scaleMax) * 100);
                const ceilingPct = Math.min(100, (item.threshold / scaleMax) * 100);
                const barColor =
                  item.status === 'overspending'
                    ? 'bg-red-600'
                    : item.status === 'near_limit'
                      ? 'bg-amber-500'
                      : 'bg-teal-700';

                return (
                  <tr key={item.category} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{formatCategoryLabel(item.category)}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        Mean {formatCurrency(item.historicalMean, currency, true)}
                      </div>
                    </td>
                    <td className="py-3 px-3 min-w-[170px]">
                      <div className="relative h-3 bg-slate-100 rounded-full overflow-visible">
                        <div
                          className={`h-full rounded-full transition-all duration-150 ${barColor}`}
                          style={{ width: `${Math.max(3, predPct)}%` }}
                        />
                        <div
                          className="absolute -top-1 bottom-[-4px] w-0.5 bg-slate-900"
                          style={{ left: `${ceilingPct}%` }}
                          title={`Ceiling: ${formatCurrency(item.threshold, currency)}`}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.predictedNextMonth, currency)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2.5">
                        <input
                          type="range"
                          min={Math.round(item.historicalMean * 0.4)}
                          max={Math.round(scaleMax)}
                          step={1}
                          aria-label={`Adjust budget slider for ${formatCategoryLabel(item.category)}`}
                          value={Math.round(item.threshold)}
                          onChange={(e) => onUpdateThreshold(item.category, Number(e.target.value))}
                          className="budget-slider w-24 cursor-pointer hidden sm:inline-block"
                        />
                        <input
                          type="number"
                          min={0}
                          step={scaleMax < 500 ? 10 : 100}
                          aria-label={`Budget threshold for ${formatCategoryLabel(item.category)}`}
                          value={Math.round(item.threshold)}
                          onChange={(e) => {
                            const rawVal = e.target.value;
                            if (rawVal === '') {
                              onUpdateThreshold(item.category, null);
                            } else {
                              const num = Number(rawVal);
                              if (Number.isFinite(num) && num >= 0) {
                                onUpdateThreshold(item.category, num);
                              }
                            }
                          }}
                          className="w-24 px-2 py-1 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                        item.deltaAmount > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {item.deltaAmount > 0 ? '+' : ''}
                      {formatCurrency(item.deltaAmount, currency)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {item.status === 'overspending' && (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          Overspending
                        </span>
                      )}
                      {item.status === 'near_limit' && (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          Near limit
                        </span>
                      )}
                      {item.status === 'within_budget' && (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Within budget
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
