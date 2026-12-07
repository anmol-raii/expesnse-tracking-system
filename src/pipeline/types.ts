export type CurrencyCode = 'NPR' | 'INR' | 'USD';

export interface RawExpenseRow {
  rowIndex: number;
  date: string;
  amount: string;
  category: string;
  description: string;
  paymentMode: string;
}

export interface DatasetAudit {
  totalRows: number;
  validDateCount: number;
  missingDateCount: number;
  missingAmountCount: number;
  missingCategoryCount: number;
  invalidAmountCount: number;
  duplicateCount: number;
  distinctRawCategories: string[];
  monthSpanCount: number;
  minDate: string | null;
  maxDate: string | null;
  meetsMinRows: boolean;
  meetsMinMonths: boolean;
}

export interface CleaningConfig {
  dropMissingDates: boolean;
  amountMissingStrategy: 'drop' | 'median_category';
  standardizeCategories: boolean;
  removeDuplicates: boolean;
  outlierStrategy: 'flag_only' | 'drop_unreviewed_only' | 'drop_all_flagged';
  keptOutlierIds: Record<string, boolean>;
}

export interface CleanExpenseRow {
  id: string;
  rowIndex: number;
  date: string;
  yearMonth: string;
  dayOfWeek: number;
  dayName: string;
  amount: number;
  category: string;
  rawCategory: string;
  description: string;
  paymentMode: string;
  isOutlier: boolean;
  outlierReason: string | null;
  isLegitimateHint: boolean;
  wasImputedAmount: boolean;
}

export interface OutlierSummary {
  rowId: string;
  date: string;
  category: string;
  amount: number;
  q1: number;
  q3: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  description: string;
  isLegitimateHint: boolean;
  isKept: boolean;
}

export interface CategoryMappingStat {
  rawCategory: string;
  normalizedCategory: string;
  count: number;
}

export interface CleaningResult {
  audit: DatasetAudit;
  cleanedRows: CleanExpenseRow[];
  outliers: OutlierSummary[];
  droppedCounts: {
    invalidDates: number;
    missingAmounts: number;
    imputedAmounts: number;
    missingCategories: number;
    duplicates: number;
    outliersRemoved: number;
  };
  categoryMappings: CategoryMappingStat[];
  cleanMonthSpan: number;
  cleanCsvText: string;
}

export interface CategoryTotal {
  category: string;
  total: number;
  sharePercent: number;
  count: number;
  monthlyAverage: number;
}

export interface MonthlyTotal {
  yearMonth: string;
  total: number;
  count: number;
  momChangePercent: number | null;
  yoyChangePercent: number | null;
}

export interface HeatmapData {
  months: string[];
  categories: string[];
  values: Record<string, Record<string, number>>;
  maxValue: number;
}

export interface DayOfWeekStat {
  dayIndex: number;
  dayName: string;
  total: number;
  averageTransaction: number;
  count: number;
}

export interface BoxplotStat {
  category: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  iqr: number;
  upperFence: number;
  outlierCount: number;
}

export interface EdaSummary {
  totalSpend: number;
  avgMonthlySpend: number;
  medianTransaction: number;
  transactionCount: number;
  monthCount: number;
  topCategory: CategoryTotal | null;
  categoryTotals: CategoryTotal[];
  top5Categories: CategoryTotal[];
  monthlyTotals: MonthlyTotal[];
  heatmap: HeatmapData;
  dayOfWeekStats: DayOfWeekStat[];
  boxplots: BoxplotStat[];
}

export interface ForecastConfig {
  targetSeries: string; // 'total' or category name
  testMonths: number; // 3..6
  horizonMonths: number; // 1..3
}

export interface ForecastPoint {
  yearMonth: string;
  predicted: number;
  lower95?: number;
  upper95?: number;
}

export interface ModelEvaluation {
  modelId: 'naive_ma' | 'linear_regression' | 'holt_winters';
  modelName: string;
  description: string;
  mae: number;
  rmse: number;
  r2: number;
  testPredictions: ForecastPoint[];
  futureForecasts: ForecastPoint[];
}

export interface CategoryForecastSummary {
  category: string;
  historicalMean: number;
  percentile75: number;
  lastMonthActual: number;
  bestModelId: ModelEvaluation['modelId'];
  bestModelName: string;
  nextMonthPredicted: number;
  horizonForecasts: ForecastPoint[];
}

export interface ForecastResult {
  targetLabel: string;
  allMonths: string[];
  actualSeries: Array<{ yearMonth: string; actual: number }>;
  splitIndex: number;
  trainCount: number;
  testCount: number;
  horizonCount: number;
  models: ModelEvaluation[];
  bestModelId: ModelEvaluation['modelId'];
  categoryForecasts: CategoryForecastSummary[];
}

export interface AdvisoryItem {
  category: string;
  historicalMean: number;
  percentile75: number;
  predictedNextMonth: number;
  defaultThreshold: number;
  threshold: number;
  customThreshold: number | null;
  deltaAmount: number;
  deltaPercent: number;
  status: 'overspending' | 'near_limit' | 'within_budget';
  message: string;
}

export interface AdvisorySummary {
  totalPredictedNextMonth: number;
  totalThreshold: number;
  totalDeltaAmount: number;
  overspendingCount: number;
  nearLimitCount: number;
  withinBudgetCount: number;
  items: AdvisoryItem[];
  overspendingRanked: AdvisoryItem[];
}
