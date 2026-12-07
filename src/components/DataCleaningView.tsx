import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Trash2, Search, Upload, FileSpreadsheet } from 'lucide-react';
import { formatCategoryLabel, formatCurrency } from '../pipeline/formatters';
import { CleaningConfig, CleaningResult, CurrencyCode } from '../pipeline/types';

interface DataCleaningViewProps {
  cleaning: CleaningResult;
  config: CleaningConfig;
  currency: CurrencyCode;
  sourceLabel: string;
  onUpdateConfig: (next: CleaningConfig) => void;
  onClearDataset: () => void;
  onUploadClick: () => void;
  onDropCsvFile: (file: File) => void;
}

export const DataCleaningView: React.FC<DataCleaningViewProps> = ({
  cleaning,
  config,
  currency,
  sourceLabel,
  onUpdateConfig,
  onClearDataset,
  onUploadClick,
  onDropCsvFile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [onlyOutliers, setOnlyOutliers] = useState(false);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);

  const { audit, cleanedRows, outliers, droppedCounts, categoryMappings, cleanMonthSpan } = cleaning;

  const uniqueCleanCategories = useMemo(
    () => Array.from(new Set(cleanedRows.map((r) => r.category))).sort(),
    [cleanedRows],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cleanedRows
      .filter((r) => {
        if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
        if (onlyOutliers && !r.isOutlier) return false;
        if (!q) return true;
        return (
          r.description.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.date.includes(q) ||
          r.paymentMode.toLowerCase().includes(q)
        );
      })
      .slice()
      .reverse();
  }, [cleanedRows, categoryFilter, onlyOutliers, searchQuery]);

  const toggleKeepOutlier = (rowId: string, nextVal: boolean) => {
    onUpdateConfig({
      ...config,
      keptOutlierIds: {
        ...config.keptOutlierIds,
        [rowId]: nextVal,
      },
    });
  };

  const applyOutlierPreset = (mode: 'legitimate_only' | 'keep_all' | 'drop_all') => {
    const nextOverrides: Record<string, boolean> = {};
    for (const o of outliers) {
      if (mode === 'keep_all') nextOverrides[o.rowId] = true;
      else if (mode === 'drop_all') nextOverrides[o.rowId] = false;
      else nextOverrides[o.rowId] = o.isLegitimateHint;
    }
    onUpdateConfig({
      ...config,
      outlierStrategy: mode === 'keep_all' ? 'flag_only' : mode === 'drop_all' ? 'drop_all_flagged' : 'drop_unreviewed_only',
      keptOutlierIds: nextOverrides,
    });
  };

  const retentionPct = audit.totalRows > 0 ? (cleanedRows.length / audit.totalRows) * 100 : 0;

  if (audit.totalRows === 0) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingCsv(true);
        }}
        onDragLeave={() => setIsDraggingCsv(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingCsv(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onDropCsvFile(file);
        }}
        className={`bg-white border-2 border-dashed rounded-xl p-8 sm:p-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors ${
          isDraggingCsv ? 'border-teal-600 bg-teal-50/40' : 'border-slate-300'
        }`}
      >
        <div className="mx-auto w-12 h-12 rounded-xl bg-teal-50 border border-teal-200/80 flex items-center justify-center text-teal-700 mb-4">
          <FileSpreadsheet className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">
          Upload Your Real Expense CSV Dataset
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto mt-2 leading-relaxed">
          Drop your Kaggle or personal finance CSV file here, or browse from your device. All cleaning, IQR outlier checks, EDA charts, forecasting models, and budget rules run locally on your real transactions.
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Select Expense CSV File
          </button>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-200 max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4 text-left text-xs">
          <div>
            <div className="font-semibold text-slate-900">Required Columns</div>
            <div className="text-slate-500 mt-1 font-mono">date · amount · category</div>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Optional Columns</div>
            <div className="text-slate-500 mt-1 font-mono">description · payment_mode</div>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Forecasting Minimum</div>
            <div className="text-slate-500 mt-1">8+ months (&ge;24 mo &amp; 1,000+ rows recommended)</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Dataset Readiness, Dropzone & Funnel */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingCsv(true);
        }}
        onDragLeave={() => setIsDraggingCsv(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingCsv(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onDropCsvFile(file);
        }}
        className={`bg-white border rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors ${
          isDraggingCsv ? 'border-teal-600 bg-teal-50/30' : 'border-slate-200/90'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              01. Data Collection &amp; Preprocessing Pipeline
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Active source: <span className="font-medium text-slate-700">{sourceLabel}</span> ·{' '}
              Span: <span className="font-mono tabular-nums">{audit.minDate ?? 'N/A'}</span> to{' '}
              <span className="font-mono tabular-nums">{audit.maxDate ?? 'N/A'}</span> · Drag and drop another CSV here anytime
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClearDataset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear Dataset
            </button>
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Load New CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4">
          <div>
            <div className="text-xs text-slate-500">Raw Transactions</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {audit.totalRows.toLocaleString()}
            </div>
            <div className="text-[11px] mt-1 flex items-center gap-1">
              {audit.meetsMinRows ? (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Meets &ge; 1,000 rows
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Below 1,000 rows
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Time Horizon</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {cleanMonthSpan} mo
            </div>
            <div className="text-[11px] mt-1 flex items-center gap-1">
              {audit.meetsMinMonths ? (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Meets &ge; 24 months
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Short history (&lt;24m)
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Clean Retained</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-teal-800 mt-0.5">
              {cleanedRows.length.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {retentionPct.toFixed(1)}% retention · {uniqueCleanCategories.length} categories
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Missing / Invalid</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {audit.missingDateCount + audit.missingAmountCount + audit.invalidAmountCount + audit.missingCategoryCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {droppedCounts.imputedAmounts} imputed · {droppedCounts.invalidDates + droppedCounts.missingAmounts + droppedCounts.missingCategories} dropped
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Duplicates Found</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {audit.duplicateCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Removed {droppedCounts.duplicates}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">IQR Outliers Flagged</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
              {outliers.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Excluded {droppedCounts.outliersRemoved}
            </div>
          </div>
        </div>

        {/* Visual Data Retention Bar */}
        <div className="mt-4 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5 font-mono tabular-nums">
            <span>Retention Funnel ({cleanedRows.length.toLocaleString()} clean of {audit.totalRows.toLocaleString()} raw)</span>
            <span>{retentionPct.toFixed(1)}% usable</span>
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-teal-700 transition-all duration-300"
              style={{ width: `${Math.min(100, retentionPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Cleaning Rules & IQR Outlier Review */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">02. Preprocessing Controls</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Toggle rules below; downstream EDA charts, forecasts, and budgets update live.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-start gap-3 text-sm cursor-pointer p-2.5 rounded-lg border border-slate-200/80 hover:bg-slate-50 transition-colors">
              <input
                type="checkbox"
                checked={config.standardizeCategories}
                onChange={(e) => onUpdateConfig({ ...config, standardizeCategories: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <div>
                <div className="font-medium text-slate-800">Standardize &amp; Merge Category Labels</div>
                <div className="text-xs text-slate-500">
                  Lowercase, trim whitespace, and merge aliases (e.g. &quot;Foods&quot;, &quot;GROCERIES&quot; &rarr; &quot;food&quot;).
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 text-sm cursor-pointer p-2.5 rounded-lg border border-slate-200/80 hover:bg-slate-50 transition-colors">
              <input
                type="checkbox"
                checked={config.removeDuplicates}
                onChange={(e) => onUpdateConfig({ ...config, removeDuplicates: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <div>
                <div className="font-medium text-slate-800">Deduplicate Exact Transactions</div>
                <div className="text-xs text-slate-500">
                  Remove repeated identical date + amount + category + description records.
                </div>
              </div>
            </label>

            <div className="pt-1">
              <label htmlFor="missing-amount-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                Missing Amount Handling
              </label>
              <select
                id="missing-amount-select"
                value={config.amountMissingStrategy}
                onChange={(e) =>
                  onUpdateConfig({
                    ...config,
                    amountMissingStrategy: e.target.value as CleaningConfig['amountMissingStrategy'],
                  })
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="median_category">Impute with category median (preserves row count)</option>
                <option value="drop">Drop rows with missing amounts</option>
              </select>
            </div>

            <div>
              <label htmlFor="outlier-strategy-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                IQR Outlier Strategy (Q3 + 1.5 &times; IQR)
              </label>
              <select
                id="outlier-strategy-select"
                value={config.outlierStrategy}
                onChange={(e) =>
                  onUpdateConfig({
                    ...config,
                    outlierStrategy: e.target.value as CleaningConfig['outlierStrategy'],
                  })
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="drop_unreviewed_only">Keep reviewed legitimate payments; drop typo spikes</option>
                <option value="flag_only">Flag only (keep all IQR outliers in analysis)</option>
                <option value="drop_all_flagged">Drop all IQR-flagged rows strictly</option>
              </select>
            </div>
          </div>
        </div>

        {/* IQR Outlier Review Queue */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">IQR Outlier Inspection Queue</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Check rows to retain legitimate high expenses while excluding data-entry typos
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyOutlierPreset('legitimate_only')}
                className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                Legitimate only
              </button>
              <button
                type="button"
                onClick={() => applyOutlierPreset('keep_all')}
                className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                Keep all
              </button>
              <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0 ml-1">
                {outliers.filter((o) => o.isKept).length}/{outliers.length} retained
              </span>
            </div>
          </div>

          {outliers.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No statistical IQR outliers detected in the current dataset.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-medium">Keep</th>
                    <th className="py-2 px-3 font-medium">Date</th>
                    <th className="py-2 px-3 font-medium">Category</th>
                    <th className="py-2 px-3 font-medium">Description</th>
                    <th className="py-2 px-3 font-medium text-right">Amount</th>
                    <th className="py-2 px-3 font-medium text-right">IQR Fence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {outliers.map((o) => (
                    <tr
                      key={o.rowId}
                      className={`transition-colors ${o.isKept ? 'hover:bg-slate-50' : 'bg-amber-50/30 hover:bg-amber-50/50'}`}
                    >
                      <td className="py-2 px-3">
                        <input
                          type="checkbox"
                          aria-label={`Keep outlier ${o.description}`}
                          checked={o.isKept}
                          onChange={(e) => toggleKeepOutlier(o.rowId, e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{o.date}</td>
                      <td className="py-2 px-3 text-slate-800 font-medium">{formatCategoryLabel(o.category)}</td>
                      <td className="py-2 px-3 text-slate-700">
                        <div>{o.description}</div>
                        <div className="text-[11px] text-slate-400">
                          {o.isLegitimateHint ? 'Likely legitimate event' : 'Probable data-entry typo'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(o.amount, currency)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatCurrency(o.upperFence, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Category Normalization Log & Clean Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Raw &rarr; Clean Category Map</h3>
          <p className="text-xs text-slate-500 mb-3">
            {audit.distinctRawCategories.length} raw labels consolidated into {uniqueCleanCategories.length} groups
          </p>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs border border-slate-200 rounded-lg">
            {categoryMappings.slice(0, 25).map((m) => (
              <div key={`${m.rawCategory}-${m.normalizedCategory}`} className="flex items-center justify-between py-2 px-3 hover:bg-slate-50">
                <div className="truncate pr-2">
                  <span className="text-slate-500">{m.rawCategory}</span>{' '}
                  <span className="text-slate-400">&rarr;</span>{' '}
                  <span className="font-medium text-slate-900">{formatCategoryLabel(m.normalizedCategory)}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">{m.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Cleaned Dataset Preview</h3>
              <p className="text-xs text-slate-500">
                Showing up to 50 recent cleaned records ({filteredRows.length.toLocaleString()} matching)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Search cleaned transactions"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search description..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 w-44 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <select
                aria-label="Filter cleaned table by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="all">All categories</option>
                {uniqueCleanCategories.map((c) => (
                  <option key={c} value={c}>
                    {formatCategoryLabel(c)}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyOutliers}
                  onChange={(e) => setOnlyOutliers(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                />
                Outliers only
              </label>
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No cleaned transactions match your current filter criteria.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-medium">Date</th>
                    <th className="py-2 px-3 font-medium">Category</th>
                    <th className="py-2 px-3 font-medium">Description</th>
                    <th className="py-2 px-3 font-medium">Payment</th>
                    <th className="py-2 px-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.slice(0, 50).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{r.date}</td>
                      <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {formatCategoryLabel(r.category)}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {r.description}
                        {r.wasImputedAmount && (
                          <span className="ml-2 text-[11px] text-teal-700">(median imputed)</span>
                        )}
                        {r.isOutlier && (
                          <span className="ml-2 text-[11px] text-amber-700">(IQR outlier)</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-500 whitespace-nowrap">{r.paymentMode}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatCurrency(r.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
