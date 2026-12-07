import React, { useMemo, useRef, useState } from 'react';
import { Upload, X, ArrowRight } from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { BudgetAdvisoryView } from './components/BudgetAdvisoryView';
import { DataCleaningView } from './components/DataCleaningView';
import { EdaView } from './components/EdaView';
import { ForecastingView } from './components/ForecastingView';
import { ReportExportView } from './components/ReportExportView';
import { computeBudgetAdvisory } from './pipeline/advisory';
import { cleanExpenseDataset, DEFAULT_CLEANING_CONFIG } from './pipeline/cleaning';
import { parseExpenseCsv } from './pipeline/csvParser';
import { computeEdaSummary } from './pipeline/eda';
import { formatCurrency } from './pipeline/formatters';
import { runForecastPipeline } from './pipeline/forecasting';
import {
  CleaningConfig,
  CurrencyCode,
  ForecastConfig,
  RawExpenseRow,
} from './pipeline/types';

type ActiveTab = 'cleaning' | 'eda' | 'forecasting' | 'advisory' | 'reports';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'cleaning', label: 'Data & Cleaning' },
  { id: 'eda', label: 'EDA Charts' },
  { id: 'forecasting', label: 'Forecasting' },
  { id: 'advisory', label: 'Budget Advisory' },
  { id: 'reports', label: 'Report & Notebooks' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('cleaning');
  const [currency, setCurrency] = useState<CurrencyCode>('NPR');

  const [rawRows, setRawRows] = useState<RawExpenseRow[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>('No dataset loaded');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [cleaningConfig, setCleaningConfig] = useState<CleaningConfig>(DEFAULT_CLEANING_CONFIG);
  const [forecastConfig, setForecastConfig] = useState<ForecastConfig>({
    targetSeries: 'total',
    testMonths: 6,
    horizonMonths: 3,
  });

  const [bufferMultiplier, setBufferMultiplier] = useState<number>(1.1);
  const [customThresholds, setCustomThresholds] = useState<Record<string, number | null>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cleaningResult = useMemo(
    () => cleanExpenseDataset(rawRows, cleaningConfig),
    [rawRows, cleaningConfig],
  );

  const edaSummary = useMemo(
    () => computeEdaSummary(cleaningResult.cleanedRows),
    [cleaningResult.cleanedRows],
  );

  const forecastResult = useMemo(
    () => runForecastPipeline(cleaningResult.cleanedRows, forecastConfig),
    [cleaningResult.cleanedRows, forecastConfig],
  );

  const advisorySummary = useMemo(
    () =>
      computeBudgetAdvisory(
        forecastResult.categoryForecasts,
        customThresholds,
        currency,
        bufferMultiplier,
      ),
    [forecastResult.categoryForecasts, customThresholds, currency, bufferMultiplier],
  );

  const sortedCategories = useMemo(
    () => edaSummary.categoryTotals.map((c) => c.category),
    [edaSummary.categoryTotals],
  );

  const loadCsvFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseExpenseCsv(text);
      if (parsed.error) {
        setUploadError(parsed.error);
        return;
      }
      setUploadError(null);
      setRawRows(parsed.rows);
      setSourceLabel(file.name);
      setCleaningConfig(DEFAULT_CLEANING_CONFIG);
      setCustomThresholds({});
      setForecastConfig((prev) => ({ ...prev, targetSeries: 'total' }));
      setActiveTab('cleaning');
    } catch {
      setUploadError('Unable to read the selected CSV file. Please verify file encoding and try again.');
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await loadCsvFile(file);
  };

  const handleClearDataset = () => {
    setUploadError(null);
    setRawRows([]);
    setSourceLabel('No dataset loaded');
    setCleaningConfig(DEFAULT_CLEANING_CONFIG);
    setCustomThresholds({});
    setForecastConfig({ targetSeries: 'total', testMonths: 6, horizonMonths: 3 });
  };

  const handleApplyBudgetPreset = (preset: 'strict' | 'balanced' | 'p75') => {
    const next: Record<string, number | null> = {};
    for (const cf of forecastResult.categoryForecasts) {
      if (preset === 'strict') next[cf.category] = Math.round(cf.historicalMean * 0.95);
      else if (preset === 'balanced') next[cf.category] = Math.round(cf.historicalMean * 1.1);
      else next[cf.category] = Math.round(cf.percentile75);
    }
    if (preset === 'balanced') {
      setBufferMultiplier(1.1);
      setCustomThresholds({});
    } else {
      setCustomThresholds(next);
    }
  };

  const triggerUploadDialog = () => {
    fileInputRef.current?.click();
  };

  const hasData = rawRows.length > 0;
  const bestModel = forecastResult.models.find((m) => m.modelId === forecastResult.bestModelId);

  const pipelineStages: Array<{
    tab: ActiveTab;
    step: string;
    title: string;
    metric: string;
  }> = [
    {
      tab: 'cleaning',
      step: '01',
      title: 'Raw Collection',
      metric: hasData ? `${cleaningResult.audit.totalRows.toLocaleString()} rows` : 'Awaiting CSV',
    },
    {
      tab: 'cleaning',
      step: '02',
      title: 'Clean & IQR',
      metric: hasData ? `${cleaningResult.cleanedRows.length.toLocaleString()} retained` : 'No data',
    },
    {
      tab: 'eda',
      step: '03',
      title: 'EDA Insights',
      metric:
        cleaningResult.cleanedRows.length > 0
          ? formatCurrency(edaSummary.totalSpend, currency, true)
          : 'No data',
    },
    {
      tab: 'forecasting',
      step: '04',
      title: 'Forecasting',
      metric: bestModel
        ? `RMSE ${formatCurrency(bestModel.rmse, currency, true)}`
        : hasData
          ? 'Need >= 8 mo'
          : 'No data',
    },
    {
      tab: 'advisory',
      step: '05',
      title: 'Budget Rules',
      metric:
        advisorySummary.items.length > 0
          ? `${advisorySummary.overspendingCount} alerts`
          : 'No data',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f8] text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileSelected}
        className="sr-only"
        aria-label="Upload expense CSV dataset"
      />

      {/* Top Bar Contract: Zone 1 Brand Lockup — Zone 2 5 Nav Links — Zone 3 Primary Action */}
      <header className="bg-white border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('cleaning')}
            aria-label="Expense Insights"
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 rounded-lg py-0.5 pr-1"
          >
            <BrandLogo
              size={32}
              className="w-7 h-7 sm:w-8 sm:h-8 transition-transform duration-150 group-hover:scale-[1.03]"
            />
            <span className="text-[15px] sm:text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Expense Insights
            </span>
          </button>

          <nav aria-label="Pipeline modules" className="hidden lg:flex items-center gap-6 h-full">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isActive
                      ? 'border-teal-700 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={triggerUploadDialog}
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload CSV
            </button>
          </div>
        </div>

        {/* Tablet & Mobile Nav Strip */}
        <nav aria-label="Mobile pipeline modules" className="lg:hidden border-t border-slate-100 px-4 sm:px-6 overflow-x-auto flex items-center gap-5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 ${
                  isActive ? 'border-teal-700 text-slate-900' : 'border-transparent text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Workspace Title & Currency Control */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Personal Expense Tracking &amp; Future Insights
            </h1>
            {hasData ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 font-mono tabular-nums">
                <span>{cleaningResult.cleanedRows.length.toLocaleString()} clean transactions</span>
                <span aria-hidden="true">·</span>
                <span>{cleaningResult.cleanMonthSpan} months</span>
                <span aria-hidden="true">·</span>
                <span>{sortedCategories.length} categories</span>
                <span aria-hidden="true">·</span>
                <span>{advisorySummary.overspendingCount} overspending alerts</span>
              </div>
            ) : (
              <div className="text-xs text-slate-500 mt-1">
                Upload a CSV file containing real transactions to run cleaning, EDA, forecasting, and budget rules
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="currency-selector" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Currency Unit
            </label>
            <select
              id="currency-selector"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 shadow-2xs"
            >
              <option value="NPR">NPR (Rs.)</option>
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
        </div>

        {/* Interactive 5-Stage Pipeline Ribbon */}
        <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-2 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {pipelineStages.map((st, idx) => {
            const isTabHighlighted = activeTab === st.tab;
            return (
              <button
                key={st.step}
                type="button"
                onClick={() => setActiveTab(st.tab)}
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isTabHighlighted
                    ? 'bg-teal-50/80 border border-teal-200 text-slate-900'
                    : 'bg-transparent border border-transparent hover:bg-slate-50 text-slate-600'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 truncate">
                    {st.step}. {st.title}
                  </div>
                  <div className="text-xs font-semibold font-mono tabular-nums text-slate-900 truncate mt-0.5">
                    {st.metric}
                  </div>
                </div>
                {idx < pipelineStages.length - 1 && (
                  <ArrowRight
                    className="w-3.5 h-3.5 text-slate-300 group-hover:text-teal-700 hidden lg:block shrink-0 transition-colors"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* CSV Upload Error Banner */}
        {uploadError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900"
          >
            <span>{uploadError}</span>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              aria-label="Dismiss CSV upload error"
              className="p-1 text-red-700 hover:text-red-950 rounded"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Active Module Workspace with Crisp Compositor-Only Transition */}
        <div key={activeTab} className="tab-enter">
          {activeTab === 'cleaning' && (
            <DataCleaningView
              cleaning={cleaningResult}
              config={cleaningConfig}
              currency={currency}
              sourceLabel={sourceLabel}
              onUpdateConfig={setCleaningConfig}
              onClearDataset={handleClearDataset}
              onUploadClick={triggerUploadDialog}
              onDropCsvFile={loadCsvFile}
            />
          )}

          {activeTab === 'eda' && (
            <EdaView
              cleanedRows={cleaningResult.cleanedRows}
              currency={currency}
              onUploadClick={triggerUploadDialog}
            />
          )}

          {activeTab === 'forecasting' && (
            <ForecastingView
              forecast={forecastResult}
              config={forecastConfig}
              categories={sortedCategories}
              currency={currency}
              onUpdateConfig={setForecastConfig}
              onUploadClick={triggerUploadDialog}
            />
          )}

          {activeTab === 'advisory' && (
            <BudgetAdvisoryView
              advisory={advisorySummary}
              currency={currency}
              bufferMultiplier={bufferMultiplier}
              onChangeBufferMultiplier={setBufferMultiplier}
              onUpdateThreshold={(cat, val) =>
                setCustomThresholds((prev) => ({ ...prev, [cat]: val }))
              }
              onApplyPresetThresholds={handleApplyBudgetPreset}
              onResetAllThresholds={() => setCustomThresholds({})}
              onUploadClick={triggerUploadDialog}
            />
          )}

          {activeTab === 'reports' && (
            <ReportExportView
              cleaning={cleaningResult}
              eda={edaSummary}
              forecast={forecastResult}
              advisory={advisorySummary}
              currency={currency}
            />
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="inline-flex items-center gap-2">
            <BrandLogo size={20} variant="subtle" />
            <span>Expense Insights · Personal Expense Tracking &amp; Future Insights System</span>
          </div>
          <span className="font-mono tabular-nums">
            Modules 01–05 · Chronological Validation · Explainable Budget Rules
          </span>
        </div>
      </footer>
    </div>
  );
}
