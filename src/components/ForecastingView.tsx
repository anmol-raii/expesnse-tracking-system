import React, { useState } from 'react';
import { Award } from 'lucide-react';
import { formatCategoryLabel, formatCurrency } from '../pipeline/formatters';
import { CurrencyCode, ForecastConfig, ForecastResult, ModelEvaluation } from '../pipeline/types';
import { ForecastComparisonChart } from './Charts';

interface ForecastingViewProps {
  forecast: ForecastResult;
  config: ForecastConfig;
  categories: string[];
  currency: CurrencyCode;
  onUpdateConfig: (next: ForecastConfig) => void;
  onUploadClick?: () => void;
}

export const ForecastingView: React.FC<ForecastingViewProps> = ({
  forecast,
  config,
  categories,
  currency,
  onUpdateConfig,
  onUploadClick,
}) => {
  const [visibleModels, setVisibleModels] = useState<Record<ModelEvaluation['modelId'], boolean>>({
    naive_ma: true,
    linear_regression: true,
    holt_winters: true,
  });

  if (forecast.allMonths.length < 8) {
    const isEmpty = forecast.allMonths.length === 0;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          {isEmpty ? 'No Dataset Loaded for Forecasting' : 'Insufficient History for Time-Series Split'}
        </h2>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          {isEmpty
            ? 'Upload a real expense CSV file spanning at least 8 months to evaluate chronological forecasting models.'
            : `Your uploaded dataset spans ${forecast.allMonths.length} month${forecast.allMonths.length === 1 ? '' : 's'}; at least 8 monthly periods are required to evaluate train/test forecasting models chronologically.`}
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

  const bestModel = forecast.models.find((m) => m.modelId === forecast.bestModelId) ?? forecast.models[0];
  const maxRmse = Math.max(1, ...forecast.models.map((m) => m.rmse));

  const toggleModelLine = (id: ModelEvaluation['modelId']) => {
    setVisibleModels((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const quickTargets = ['total', ...categories.slice(0, 5)];

  return (
    <div className="space-y-6">
      {/* Controls & Chronological Split Configuration */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              04. Time-Series Forecasting &amp; Model Evaluation
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Strict chronological holdout split ({forecast.trainCount} train months &rarr; {forecast.testCount} test months) · Zero future data leakage
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label htmlFor="forecast-test-split" className="block text-[11px] font-medium text-slate-500 mb-1">
                Test Split Window
              </label>
              <select
                id="forecast-test-split"
                value={config.testMonths}
                onChange={(e) => onUpdateConfig({ ...config, testMonths: Number(e.target.value) })}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {[3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    Last {n} months
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="forecast-horizon" className="block text-[11px] font-medium text-slate-500 mb-1">
                Forecast Horizon
              </label>
              <select
                id="forecast-horizon"
                value={config.horizonMonths}
                onChange={(e) => onUpdateConfig({ ...config, horizonMonths: Number(e.target.value) })}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {[1, 2, 3].map((h) => (
                  <option key={h} value={h}>
                    {h} month{h > 1 ? 's' : ''} ahead
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* One-Click Segmented Series Selector */}
        <div className="flex flex-wrap items-center gap-1.5 pt-4 pb-4 border-b border-slate-100">
          <span className="text-xs font-medium text-slate-500 mr-2">Target Series:</span>
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {quickTargets.map((target) => {
              const isSelected = config.targetSeries === target;
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => onUpdateConfig({ ...config, targetSeries: target })}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {target === 'total' ? 'Total Spend' : formatCategoryLabel(target)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary Horizon KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
          <div>
            <div className="text-xs text-slate-500">Top Evaluated Model</div>
            <div className="text-base font-semibold text-teal-800 mt-1 flex items-center gap-1.5">
              <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{bestModel?.modelName ?? 'N/A'}</span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
              Lowest test RMSE ({bestModel ? formatCurrency(bestModel.rmse, currency) : '—'})
            </div>
          </div>

          {bestModel?.futureForecasts.map((pt, idx) => (
            <div key={pt.yearMonth}>
              <div className="text-xs text-slate-500">
                Horizon +{idx + 1} ({pt.yearMonth})
              </div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatCurrency(pt.predicted, currency)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                95% CI: {formatCurrency(pt.lower95 ?? pt.predicted, currency, true)} –{' '}
                {formatCurrency(pt.upper95 ?? pt.predicted, currency, true)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Actual vs Predicted + Future Forecast Chart */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Actual vs. Predicted &amp; Future Forecast ({formatCategoryLabel(forecast.targetLabel)})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Toggle model overlays below · Solid black line shows actuals · Shaded band shows 95% confidence interval
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={visibleModels.naive_ma}
                onChange={() => toggleModelLine('naive_ma')}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span className="w-3 h-0.5 bg-slate-400 inline-block" aria-hidden="true" />
              Moving Avg
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={visibleModels.linear_regression}
                onChange={() => toggleModelLine('linear_regression')}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span className="w-3 h-0.5 bg-sky-600 inline-block" aria-hidden="true" />
              Linear Regression
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={visibleModels.holt_winters}
                onChange={() => toggleModelLine('holt_winters')}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span className="w-3 h-0.5 bg-teal-700 inline-block" aria-hidden="true" />
              Holt-Winters
            </label>
          </div>
        </div>

        <ForecastComparisonChart
          forecast={forecast}
          visibleModels={visibleModels}
          currency={currency}
        />
      </div>

      {/* Unified MAE / RMSE / R² Model Comparison Table */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-1">
          Holdout Model Comparison (MAE, RMSE, R&sup2;)
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Evaluated strictly on the final {forecast.testCount} unseen chronological months (lower MAE/RMSE is better)
        </p>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-medium">Model</th>
                <th className="py-2.5 px-4 font-medium">Features &amp; Approach</th>
                <th className="py-2.5 px-4 font-medium text-right">MAE</th>
                <th className="py-2.5 px-4 font-medium text-right">RMSE (Visual Scale)</th>
                <th className="py-2.5 px-4 font-medium text-right">R&sup2;</th>
                <th className="py-2.5 px-4 font-medium text-right">Next Month Forecast</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.models.map((m) => {
                const isBest = m.modelId === forecast.bestModelId;
                const rmsePct = Math.max(8, (m.rmse / maxRmse) * 100);
                return (
                  <tr key={m.modelId} className={isBest ? 'bg-teal-50/45' : 'hover:bg-slate-50'}>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {m.modelName}
                      {isBest && (
                        <span className="ml-2 text-[11px] font-medium text-teal-800">· Selected</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{m.description}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(m.mae, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 min-w-[160px]">
                      <div className="flex flex-col items-end gap-1">
                        <span>{formatCurrency(m.rmse, currency)}</span>
                        <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isBest ? 'bg-teal-700' : 'bg-slate-400'}`}
                            style={{ width: `${rmsePct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {m.r2.toFixed(3)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-teal-800">
                      {m.futureForecasts[0] ? formatCurrency(m.futureForecasts[0].predicted, currency) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category-Level Forecasts (Click any category row to jump directly to its chart!) */}
      <div className="bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-1">
          Per-Category Monthly Forecasts
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Click any category row to inspect its chronological forecast curve above
        </p>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-medium">Category</th>
                <th className="py-2.5 px-4 font-medium">Best Model</th>
                <th className="py-2.5 px-4 font-medium text-right">Historical Avg</th>
                <th className="py-2.5 px-4 font-medium text-right">75th Percentile</th>
                <th className="py-2.5 px-4 font-medium text-right">Last Month</th>
                <th className="py-2.5 px-4 font-medium text-right">Next Month Pred</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.categoryForecasts.map((cf) => {
                const isActiveTarget = config.targetSeries === cf.category;
                return (
                  <tr
                    key={cf.category}
                    onClick={() => onUpdateConfig({ ...config, targetSeries: cf.category })}
                    className={`cursor-pointer transition-colors ${
                      isActiveTarget ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {formatCategoryLabel(cf.category)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{cf.bestModelName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(cf.historicalMean, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(cf.percentile75, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatCurrency(cf.lastMonthActual, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-teal-800">
                      {formatCurrency(cf.nextMonthPredicted, currency)}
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
