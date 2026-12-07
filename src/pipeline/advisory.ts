import { formatCurrency } from './formatters';
import {
  AdvisoryItem,
  AdvisorySummary,
  CategoryForecastSummary,
  CleaningResult,
  CurrencyCode,
  EdaSummary,
  ForecastResult,
} from './types';

export function computeBudgetAdvisory(
  categoryForecasts: CategoryForecastSummary[],
  customThresholds: Record<string, number | null>,
  currency: CurrencyCode,
  defaultBufferMultiplier = 1.1,
): AdvisorySummary {
  const items: AdvisoryItem[] = categoryForecasts.map((cf) => {
    const defaultThreshold = Math.round(cf.historicalMean * defaultBufferMultiplier);
    const custom = customThresholds[cf.category] ?? null;
    const threshold = custom !== null && Number.isFinite(custom) && custom > 0 ? custom : defaultThreshold;

    const predicted = cf.nextMonthPredicted;
    const deltaAmount = predicted - threshold;
    const deltaPercent = threshold > 0 ? (deltaAmount / threshold) * 100 : 0;

    let status: AdvisoryItem['status'] = 'within_budget';
    if (predicted > threshold) {
      status = 'overspending';
    } else if (predicted >= threshold * 0.92) {
      status = 'near_limit';
    }

    const catLabel = cf.category.charAt(0).toUpperCase() + cf.category.slice(1);
    let message: string;
    if (status === 'overspending') {
      const reductionPct = predicted > 0 ? Math.round((deltaAmount / predicted) * 100) : 0;
      message = `${catLabel}: predicted ${formatCurrency(predicted, currency)} vs threshold ${formatCurrency(threshold, currency)} -> reduce by about ${formatCurrency(deltaAmount, currency)} (${reductionPct}%).`;
    } else if (status === 'near_limit') {
      const headroom = Math.max(0, threshold - predicted);
      message = `${catLabel}: predicted ${formatCurrency(predicted, currency)} is within ${formatCurrency(headroom, currency)} of budget ceiling (${formatCurrency(threshold, currency)}).`;
    } else {
      const savings = Math.max(0, threshold - predicted);
      message = `${catLabel}: on track with ${formatCurrency(savings, currency)} headroom below ${formatCurrency(threshold, currency)} threshold.`;
    }

    return {
      category: cf.category,
      historicalMean: cf.historicalMean,
      percentile75: cf.percentile75,
      predictedNextMonth: predicted,
      defaultThreshold,
      threshold,
      customThreshold: custom,
      deltaAmount,
      deltaPercent,
      status,
      message,
    };
  });

  const overspendingRanked = items
    .filter((i) => i.status === 'overspending')
    .sort((a, b) => b.deltaAmount - a.deltaAmount);

  const totalPredictedNextMonth = items.reduce((acc, i) => acc + i.predictedNextMonth, 0);
  const totalThreshold = items.reduce((acc, i) => acc + i.threshold, 0);

  return {
    totalPredictedNextMonth,
    totalThreshold,
    totalDeltaAmount: totalPredictedNextMonth - totalThreshold,
    overspendingCount: overspendingRanked.length,
    nearLimitCount: items.filter((i) => i.status === 'near_limit').length,
    withinBudgetCount: items.filter((i) => i.status === 'within_budget').length,
    items,
    overspendingRanked,
  };
}

export function buildAdvisoryMarkdownReport(
  cleaning: CleaningResult,
  eda: EdaSummary,
  forecast: ForecastResult,
  advisory: AdvisorySummary,
  currency: CurrencyCode,
): string {
  const bestModel = forecast.models.find((m) => m.modelId === forecast.bestModelId);
  const nextPred = bestModel?.futureForecasts[0];

  const lines: string[] = [
    '# Personal Expense Tracking and Future Insights — Pipeline Report',
    '',
    '## 1. Dataset & Cleaning Summary (Modules 1 & 2)',
    `- Raw Records Loaded: ${cleaning.audit.totalRows.toLocaleString()}`,
    `- Clean Records Retained: ${cleaning.cleanedRows.length.toLocaleString()}`,
    `- Time Span: ${cleaning.audit.minDate ?? 'N/A'} to ${cleaning.audit.maxDate ?? 'N/A'} (${cleaning.cleanMonthSpan} months)`,
    `- Dropped Invalid Dates: ${cleaning.droppedCounts.invalidDates}`,
    `- Dropped Duplicates: ${cleaning.droppedCounts.duplicates}`,
    `- IQR Outliers Flagged: ${cleaning.outliers.length} (Removed: ${cleaning.droppedCounts.outliersRemoved})`,
    '',
    '## 2. Exploratory Spending Summary (Module 3)',
    `- Total Clean Spending: ${formatCurrency(eda.totalSpend, currency)}`,
    `- Average Monthly Spend: ${formatCurrency(eda.avgMonthlySpend, currency)}`,
    `- Top Category: ${eda.topCategory ? `${eda.topCategory.category} (${formatCurrency(eda.topCategory.total, currency)}, ${eda.topCategory.sharePercent.toFixed(1)}%)` : 'N/A'}`,
    '',
    '## 3. Forecasting Model Comparison (Module 4)',
    `- Chronological Split: ${forecast.trainCount} train months / ${forecast.testCount} test months`,
    `- Best Evaluated Model: ${bestModel ? bestModel.modelName : 'N/A'}`,
    `- Next Month Total Forecast (${nextPred?.yearMonth ?? 'Next'}): ${nextPred ? formatCurrency(nextPred.predicted, currency) : 'N/A'}`,
    '',
    '| Model | MAE | RMSE | R² |',
    '| --- | ---: | ---: | ---: |',
    ...forecast.models.map(
      (m) => `| ${m.modelName} | ${Math.round(m.mae).toLocaleString()} | ${Math.round(m.rmse).toLocaleString()} | ${m.r2.toFixed(3)} |`,
    ),
    '',
    '## 4. Rule-Based Budget Advisory (Module 5)',
    `- Total Predicted Next Month (Category Sum): ${formatCurrency(advisory.totalPredictedNextMonth, currency)}`,
    `- Combined Budget Threshold: ${formatCurrency(advisory.totalThreshold, currency)}`,
    `- Overspending Categories: ${advisory.overspendingCount}`,
    '',
    '### Actionable Alerts',
    ...advisory.items.map((item) => `- [${item.status.toUpperCase()}] ${item.message}`),
    '',
  ];

  return lines.join('\n');
}

export interface NotebookTemplateFile {
  path: string;
  title: string;
  description: string;
  content: string;
}

function makeNotebookJson(cells: Array<{ cell_type: 'markdown' | 'code'; source: string[] }>): string {
  return JSON.stringify(
    {
      cells: cells.map((c) => ({
        cell_type: c.cell_type,
        metadata: {},
        source: c.source.map((line, i) => (i < c.source.length - 1 ? `${line}\n` : line)),
        ...(c.cell_type === 'code' ? { execution_count: null, outputs: [] } : {}),
      })),
      metadata: {
        kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
        language_info: { name: 'python', version: '3.11' },
      },
      nbformat: 4,
      nbformat_minor: 5,
    },
    null,
    2,
  );
}

export function getFypNotebookTemplates(): NotebookTemplateFile[] {
  const cleaningPy = `import pandas as pd
import numpy as np

CATEGORY_MAP = {
    "foods": "food",
    "groceries": "food",
    "groceries & dining": "food",
    "rent": "housing",
    "apartment rent": "housing",
    "transportation": "transport",
    "commute": "transport",
    "bills": "utilities",
    "electric & water": "utilities",
    "health": "healthcare",
    "medical": "healthcare",
    "fun": "entertainment",
    "books": "education",
}

def load_and_clean_expenses(raw_csv_path: str, output_csv_path: str) -> pd.DataFrame:
    df = pd.read_csv(raw_csv_path)
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df = df.dropna(subset=["date", "category"]).copy()
    df["category"] = (
        df["category"].astype(str).str.strip().str.lower().replace(CATEGORY_MAP)
    )
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce")
    df["amount"] = df.groupby("category")["amount"].transform(
        lambda s: s.fillna(s.median())
    )
    df = df[df["amount"] > 0].drop_duplicates().sort_values("date")

    # Flag IQR outliers per category for review before removal
    q1 = df.groupby("category")["amount"].transform(lambda s: s.quantile(0.25))
    q3 = df.groupby("category")["amount"].transform(lambda s: s.quantile(0.75))
    iqr = q3 - q1
    df["is_iqr_outlier"] = df["amount"] > (q3 + 1.5 * iqr)
    df.to_csv(output_csv_path, index=False)
    return df
`;

  const modelsPy = `import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score
from statsmodels.tsa.holtwinters import ExponentialSmoothing

def evaluate_monthly_models(monthly_series: pd.Series, test_months: int = 6):
    df = monthly_series.to_frame(name="amount").copy()
    df["t"] = np.arange(len(df))
    df["month_num"] = df.index.month
    df["sin_m"] = np.sin(2 * np.pi * (df["month_num"] - 1) / 12)
    df["cos_m"] = np.cos(2 * np.pi * (df["month_num"] - 1) / 12)
    df["lag_1"] = df["amount"].shift(1)
    df["lag_2"] = df["amount"].shift(2)
    df["roll_3"] = df["amount"].shift(1).rolling(3).mean()
    df = df.dropna()

    train = df.iloc[:-test_months]
    test = df.iloc[-test_months:]

    features = ["t", "sin_m", "cos_m", "lag_1", "lag_2", "roll_3"]
    lr = Ridge(alpha=0.1).fit(train[features], train["amount"])
    lr_pred = lr.predict(test[features])

    hw = ExponentialSmoothing(
        train["amount"], trend="add", seasonal="add", seasonal_periods=12
    ).fit()
    hw_pred = hw.forecast(len(test))

    ma_pred = np.repeat(train["amount"].iloc[-3:].mean(), len(test))

    results = []
    for name, pred in [("Moving Average", ma_pred), ("Linear Regression", lr_pred), ("Holt-Winters", hw_pred)]:
        results.append({
            "model": name,
            "MAE": mean_absolute_error(test["amount"], pred),
            "RMSE": root_mean_squared_error(test["amount"], pred),
            "R2": r2_score(test["amount"], pred),
        })
    return pd.DataFrame(results)
`;

  const advisoryPy = `def generate_budget_advisory(predictions: dict, thresholds: dict) -> list[dict]:
    advisories = []
    for cat, pred in predictions.items():
        limit = thresholds.get(cat, pred * 1.1)
        delta = pred - limit
        status = "overspending" if delta > 0 else "within_budget"
        advisories.append({
            "category": cat,
            "predicted": round(pred, 2),
            "threshold": round(limit, 2),
            "delta": round(delta, 2),
            "status": status,
        })
    return sorted(advisories, key=lambda x: x["delta"], reverse=True)
`;

  const nb01 = makeNotebookJson([
    { cell_type: 'markdown', source: ['# Module 1 & 2: Data Collection, Inspection & Cleaning', 'Load raw Kaggle CSV, check >=24 months & >=1,000 rows, standardize categories, deduplicate, and flag IQR outliers.'] },
    { cell_type: 'code', source: ['import pandas as pd', 'from src.cleaning import load_and_clean_expenses', '', 'raw_df = pd.read_csv("data/raw/expenses.csv")', 'print(raw_df.info())', 'print(raw_df.isna().sum())', '', 'clean_df = load_and_clean_expenses("data/raw/expenses.csv", "data/processed/clean_expenses.csv")', 'print("Cleaned shape:", clean_df.shape)', 'print("IQR flagged outliers:", clean_df["is_iqr_outlier"].sum())'] },
  ]);

  const nb02 = makeNotebookJson([
    { cell_type: 'markdown', source: ['# Module 3: Exploratory Data Analysis & Visualization', 'Generate bar/pie category totals, monthly trends, category x month heatmap, MoM/YoY, day-of-week, and boxplots.'] },
    { cell_type: 'code', source: ['import pandas as pd', 'import matplotlib.pyplot as plt', 'import seaborn as sns', '', 'df = pd.read_csv("data/processed/clean_expenses.csv", parse_dates=["date"])', 'df["year_month"] = df["date"].dt.to_period("M")', 'monthly = df.groupby("year_month")["amount"].sum()', 'monthly.plot(title="Monthly Total Spending Trend", figsize=(12, 4))', 'plt.tight_layout()', 'plt.savefig("outputs/figures/monthly_trend.png")'] },
  ]);

  const nb03 = makeNotebookJson([
    { cell_type: 'markdown', source: ['# Module 4: Time-Series Forecasting Models', 'Compare Moving Average baseline, Linear Regression (lag + seasonal features), and Holt-Winters using strict chronological split.'] },
    { cell_type: 'code', source: ['import pandas as pd', 'from src.models import evaluate_monthly_models', '', 'df = pd.read_csv("data/processed/clean_expenses.csv", parse_dates=["date"])', 'monthly = df.set_index("date")["amount"].resample("MS").sum()', 'comparison = evaluate_monthly_models(monthly, test_months=6)', 'print(comparison)'] },
  ]);

  const nb04 = makeNotebookJson([
    { cell_type: 'markdown', source: ['# Module 5: Explainable Rule-Based Budget Advisory', 'Compare next-month predicted spend against average * 1.10 or custom category budgets.'] },
    { cell_type: 'code', source: ['import pandas as pd', 'from src.advisory import generate_budget_advisory', 'from src.models import evaluate_monthly_models', '', 'df = pd.read_csv("data/processed/clean_expenses.csv", parse_dates=["date"])', 'monthly_cat = df.groupby([df["date"].dt.to_period("M"), "category"])["amount"].sum().unstack(fill_value=0)', 'predictions = {cat: float(monthly_cat[cat].iloc[-3:].mean()) for cat in monthly_cat.columns}', 'thresholds = {cat: float(monthly_cat[cat].mean() * 1.10) for cat in monthly_cat.columns}', 'for row in generate_budget_advisory(predictions, thresholds):', '    print(row)'] },
  ]);

  const nb05 = makeNotebookJson([
    { cell_type: 'markdown', source: ['# End-to-End Pipeline Runner (05_full_pipeline.ipynb)', 'Runs Modules 1 to 5 in sequence and exports figures and budget advisory reports.'] },
    { cell_type: 'code', source: ['from src.cleaning import load_and_clean_expenses', 'from src.models import evaluate_monthly_models', 'from src.advisory import generate_budget_advisory', '', 'df = load_and_clean_expenses("data/raw/expenses.csv", "data/processed/clean_expenses.csv")', 'monthly = df.set_index("date")["amount"].resample("MS").sum()', 'print(evaluate_monthly_models(monthly, test_months=6))'] },
  ]);

  return [
    {
      path: 'src/cleaning.py',
      title: 'Reusable Cleaning Module',
      description: 'Pandas date parsing, category normalization, median imputation, deduplication, and IQR flagging.',
      content: cleaningPy,
    },
    {
      path: 'src/models.py',
      title: 'Forecasting Evaluation Module',
      description: 'Chronological split comparing Moving Average, Ridge Linear Regression, and Holt-Winters.',
      content: modelsPy,
    },
    {
      path: 'src/advisory.py',
      title: 'Budget Advisory Rules Module',
      description: 'Deterministic threshold comparison and ranked overspending warnings.',
      content: advisoryPy,
    },
    {
      path: 'notebooks/01_data_collection_and_cleaning.ipynb',
      title: '01 Data Collection & Cleaning',
      description: 'Jupyter notebook implementing Modules 1 and 2.',
      content: nb01,
    },
    {
      path: 'notebooks/02_eda_and_visualization.ipynb',
      title: '02 EDA & Visualization',
      description: 'Jupyter notebook implementing Module 3 Matplotlib/Seaborn charts.',
      content: nb02,
    },
    {
      path: 'notebooks/03_forecasting_models.ipynb',
      title: '03 Forecasting Models',
      description: 'Jupyter notebook implementing Module 4 chronological evaluation.',
      content: nb03,
    },
    {
      path: 'notebooks/04_budget_advisory.ipynb',
      title: '04 Budget Advisory',
      description: 'Jupyter notebook implementing Module 5 threshold recommendations.',
      content: nb04,
    },
    {
      path: 'notebooks/05_full_pipeline.ipynb',
      title: '05 Full Pipeline Demo',
      description: 'Clean end-to-end presentation notebook running all five modules.',
      content: nb05,
    },
  ];
}
