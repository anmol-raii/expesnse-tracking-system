import React, { useMemo, useState } from 'react';
import { computeEdaSummary } from '../pipeline/eda';
import { formatCategoryLabel, formatCurrency } from '../pipeline/formatters';
import { CleanExpenseRow, CurrencyCode } from '../pipeline/types';
import {
  CategoryBarAndDonut,
  CategoryMonthHeatmap,
  DayOfWeekAndBoxplots,
  MonthlyTrendChart,
} from './Charts';

interface EdaViewProps {
  cleanedRows: CleanExpenseRow[];
  currency: CurrencyCode;
  onUploadClick?: () => void;
}

export const EdaView: React.FC<EdaViewProps> = ({ cleanedRows, currency, onUploadClick }) => {
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const availableYears = useMemo(
    () => Array.from(new Set(cleanedRows.map((r) => r.date.slice(0, 4)))).sort(),
    [cleanedRows],
  );

  const yearScopedRows = useMemo(
    () =>
      selectedYear === 'all'
        ? cleanedRows
        : cleanedRows.filter((r) => r.date.startsWith(`${selectedYear}-`)),
    [cleanedRows, selectedYear],
  );

  const edaAllInYear = useMemo(() => computeEdaSummary(yearScopedRows), [yearScopedRows]);

  const focusedRows = useMemo(
    () =>
      selectedCategory
        ? yearScopedRows.filter((r) => r.category === selectedCategory)
        : yearScopedRows,
    [yearScopedRows, selectedCategory],
  );

  const edaFocused = useMemo(
    () => (selectedCategory ? computeEdaSummary(focusedRows) : edaAllInYear),
    [selectedCategory, focusedRows, edaAllInYear],
  );

  if (cleanedRows.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <h2 className="text-base font-semibold text-slate-900">No Cleaned Data Available for Analysis</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Upload a real expense CSV file to generate category breakdowns, monthly trends, heatmaps, and weekday spending patterns.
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
      {/* Header & Year Scope Filter */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              03. Exploratory Data Analysis &amp; Spending Patterns
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Click any category bar, donut slice, or heatmap row to cross-filter monthly trends and weekday patterns
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                Focused: {formatCategoryLabel(selectedCategory)} &times;
              </button>
            )}
            <div className="flex items-center gap-2">
              <label htmlFor="eda-year-filter" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                Time Scope
              </label>
              <select
                id="eda-year-filter"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="all">All Years ({availableYears.length} yrs)</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    Year {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
          <div>
            <div className="text-xs text-slate-500">
              {selectedCategory ? `${formatCategoryLabel(selectedCategory)} Spend` : 'Total Cleaned Spend'}
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatCurrency(edaFocused.totalSpend, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {edaFocused.transactionCount.toLocaleString()} transactions across {edaFocused.monthCount} months
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Monthly Average</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatCurrency(edaFocused.avgMonthlySpend, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Mean outflow per month</div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Top Category (Year Scope)</div>
            <div className="text-2xl font-semibold text-teal-800 mt-0.5">
              {edaAllInYear.topCategory ? formatCategoryLabel(edaAllInYear.topCategory.category) : 'N/A'}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
              {edaAllInYear.topCategory
                ? `${formatCurrency(edaAllInYear.topCategory.total, currency)} (${edaAllInYear.topCategory.sharePercent.toFixed(1)}%)`
                : ''}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Median Transaction</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatCurrency(edaFocused.medianTransaction, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">50th percentile ticket size</div>
          </div>
        </div>
      </div>

      {/* Category Totals (Bar & Donut) */}
      <CategoryBarAndDonut
        categories={edaAllInYear.categoryTotals}
        currency={currency}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
      />

      {/* Monthly Total Trend */}
      <MonthlyTrendChart
        monthlyTotals={edaFocused.monthlyTotals}
        currency={currency}
        subtitle={selectedCategory ? formatCategoryLabel(selectedCategory) : undefined}
      />

      {/* Category x Month Heatmap */}
      <CategoryMonthHeatmap
        heatmap={edaAllInYear.heatmap}
        currency={currency}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
      />

      {/* Top 5 Categories + Recent MoM & YoY Comparison Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Top 5 Spending Categories</h3>
          <p className="text-xs text-slate-500 mb-4">Click any row to isolate its trend &amp; MoM growth</p>
          <table className="w-full text-left border-collapse text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 font-medium">Category</th>
                <th className="py-2 font-medium text-right">Monthly Avg</th>
                <th className="py-2 font-medium text-right">Total</th>
                <th className="py-2 font-medium text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {edaAllInYear.top5Categories.map((cat, idx) => {
                const isSelected = selectedCategory === cat.category;
                return (
                  <tr
                    key={cat.category}
                    onClick={() => setSelectedCategory(isSelected ? null : cat.category)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 font-medium text-slate-900">
                      <span className="font-mono text-slate-400 mr-2">0{idx + 1}</span>
                      {formatCategoryLabel(cat.category)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(cat.monthlyAverage, currency)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatCurrency(cat.total, currency)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-teal-800">
                      {cat.sharePercent.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">
            Month-over-Month &amp; Year-over-Year Growth
            {selectedCategory ? ` (${formatCategoryLabel(selectedCategory)})` : ''}
          </h3>
          <p className="text-xs text-slate-500 mb-4">Recent 12 monthly periods compared chronologically</p>
          <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-medium">Month</th>
                  <th className="py-2 px-3 font-medium text-right">Transactions</th>
                  <th className="py-2 px-3 font-medium text-right">Monthly Spend</th>
                  <th className="py-2 px-3 font-medium text-right">MoM %</th>
                  <th className="py-2 px-3 font-medium text-right">YoY %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {edaFocused.monthlyTotals
                  .slice()
                  .reverse()
                  .slice(0, 12)
                  .map((m) => (
                    <tr key={m.yearMonth} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono tabular-nums font-medium text-slate-900">
                        {m.yearMonth}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">{m.count}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatCurrency(m.total, currency)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          m.momChangePercent === null
                            ? 'text-slate-400'
                            : m.momChangePercent > 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {m.momChangePercent === null
                          ? '—'
                          : `${m.momChangePercent >= 0 ? '+' : ''}${m.momChangePercent.toFixed(1)}%`}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          m.yoyChangePercent === null
                            ? 'text-slate-400'
                            : m.yoyChangePercent > 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {m.yoyChangePercent === null
                          ? '—'
                          : `${m.yoyChangePercent >= 0 ? '+' : ''}${m.yoyChangePercent.toFixed(1)}%`}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Day of Week & Boxplot Stats */}
      <DayOfWeekAndBoxplots
        dayOfWeekStats={edaFocused.dayOfWeekStats}
        boxplots={edaAllInYear.boxplots}
        currency={currency}
      />
    </div>
  );
};
