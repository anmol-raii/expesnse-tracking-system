import React, { useMemo, useState } from 'react';
import { Download, FileCode2, FileSpreadsheet, FileText } from 'lucide-react';
import {
  buildAdvisoryMarkdownReport,
  getFypNotebookTemplates,
} from '../pipeline/advisory';
import {
  AdvisorySummary,
  CleaningResult,
  CurrencyCode,
  EdaSummary,
  ForecastResult,
} from '../pipeline/types';

interface ReportExportViewProps {
  cleaning: CleaningResult;
  eda: EdaSummary;
  forecast: ForecastResult;
  advisory: AdvisorySummary;
  currency: CurrencyCode;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ReportExportView: React.FC<ReportExportViewProps> = ({
  cleaning,
  eda,
  forecast,
  advisory,
  currency,
}) => {
  const templates = useMemo(() => getFypNotebookTemplates(), []);
  const [selectedFilePath, setSelectedFilePath] = useState<string>(templates[0].path);

  const reportMarkdown = useMemo(
    () => buildAdvisoryMarkdownReport(cleaning, eda, forecast, advisory, currency),
    [cleaning, eda, forecast, advisory, currency],
  );

  const activeTemplate = templates.find((t) => t.path === selectedFilePath) ?? templates[0];

  return (
    <div className="space-y-6">
      {/* Primary Pipeline Exports */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">
            Pipeline Deliverables &amp; Jupyter Project Exports
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Export processed CSV data, the generated budget advisory summary, and runnable Python/Jupyter templates structured for your 5-notebook repository
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
          <div className="border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileSpreadsheet className="w-4 h-4 text-teal-700" aria-hidden="true" />
                clean_expenses.csv
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {cleaning.cleanedRows.length > 0
                  ? `${cleaning.cleanedRows.length.toLocaleString()} cleaned rows with standardized categories, ISO dates, and IQR outlier flags.`
                  : 'Upload a real expense CSV first to generate clean_expenses.csv.'}
              </p>
            </div>
            <button
              type="button"
              disabled={cleaning.cleanedRows.length === 0}
              onClick={() => triggerDownload('clean_expenses.csv', cleaning.cleanCsvText, 'text/csv;charset=utf-8')}
              className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download Clean CSV
            </button>
          </div>

          <div className="border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileText className="w-4 h-4 text-teal-700" aria-hidden="true" />
                budget_advisory_report.md
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {cleaning.cleanedRows.length > 0
                  ? 'Complete Markdown summary covering cleaning audit, EDA totals, MAE/RMSE/R² evaluation, and ranked budget alerts.'
                  : 'Upload a real expense CSV first to populate the Markdown advisory report.'}
              </p>
            </div>
            <button
              type="button"
              disabled={cleaning.cleanedRows.length === 0}
              onClick={() =>
                triggerDownload('budget_advisory_report.md', reportMarkdown, 'text/markdown;charset=utf-8')
              }
              className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download Advisory Report
            </button>
          </div>

          <div className="border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileCode2 className="w-4 h-4 text-teal-700" aria-hidden="true" />
                Selected Python / Notebook File
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Download any of the 5 Jupyter notebooks (.ipynb) or reusable Python modules (src/*.py) from the browser below.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  activeTemplate.path.split('/').pop() ?? 'template.txt',
                  activeTemplate.content,
                  'text/plain;charset=utf-8',
                )
              }
              className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download {activeTemplate.path.split('/').pop()}
            </button>
          </div>
        </div>
      </div>

      {/* Live Advisory Report Preview + Python/Notebook Structure Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Generated Advisory Summary</h3>
          <p className="text-xs text-slate-500 mb-3">Live output synced with your active dataset &amp; budget thresholds</p>
          <pre className="p-3.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono text-slate-800 whitespace-pre-wrap max-h-96 overflow-y-auto leading-relaxed">
            {reportMarkdown}
          </pre>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Python &amp; Jupyter Notebook Repository Templates
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Structured to match `expense-insights-system/` (modules 01–05 + `src/*.py`)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5 border border-slate-200 rounded divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {templates.map((tpl) => {
                const isActive = tpl.path === activeTemplate.path;
                return (
                  <button
                    key={tpl.path}
                    type="button"
                    onClick={() => setSelectedFilePath(tpl.path)}
                    className={`w-full text-left p-2.5 transition-colors ${
                      isActive ? 'bg-teal-50 text-teal-900' : 'bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-mono font-medium truncate">{tpl.path}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{tpl.description}</div>
                  </button>
                );
              })}
            </div>

            <div className="md:col-span-7 flex flex-col">
              <div className="flex items-center justify-between px-3 py-2 bg-slate-100 border border-b-0 border-slate-200 rounded-t text-xs">
                <span className="font-mono font-medium text-slate-800 truncate">{activeTemplate.path}</span>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      activeTemplate.path.split('/').pop() ?? 'file.txt',
                      activeTemplate.content,
                      'text/plain;charset=utf-8',
                    )
                  }
                  className="text-teal-800 hover:text-teal-950 font-medium whitespace-nowrap ml-2"
                >
                  Save file
                </button>
              </div>
              <pre className="p-3 bg-slate-900 text-slate-100 border border-slate-200 rounded-b text-[11px] font-mono overflow-auto max-h-88 leading-relaxed">
                {activeTemplate.content}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
