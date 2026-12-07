import {
  CategoryMappingStat,
  CleanExpenseRow,
  CleaningConfig,
  CleaningResult,
  DatasetAudit,
  OutlierSummary,
  RawExpenseRow,
} from './types';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CATEGORY_SYNONYMS: Record<string, string> = {
  food: 'food',
  foods: 'food',
  dining: 'food',
  groceries: 'food',
  'groceries & dining': 'food',
  grocery: 'food',
  restaurant: 'food',
  snacks: 'food',
  housing: 'housing',
  rent: 'housing',
  'apartment rent': 'housing',
  house: 'housing',
  accommodation: 'housing',
  transport: 'transport',
  transportation: 'transport',
  commute: 'transport',
  travel: 'transport',
  fuel: 'transport',
  taxi: 'transport',
  utilities: 'utilities',
  utility: 'utilities',
  bills: 'utilities',
  'electric & water': 'utilities',
  electricity: 'utilities',
  internet: 'utilities',
  shopping: 'shopping',
  apparel: 'shopping',
  clothing: 'shopping',
  'personal care': 'shopping',
  healthcare: 'healthcare',
  health: 'healthcare',
  medical: 'healthcare',
  medicine: 'healthcare',
  pharmacy: 'healthcare',
  entertainment: 'entertainment',
  fun: 'entertainment',
  leisure: 'entertainment',
  movies: 'entertainment',
  education: 'education',
  books: 'education',
  study: 'education',
  tuition: 'education',
};

export const DEFAULT_CLEANING_CONFIG: CleaningConfig = {
  dropMissingDates: true,
  amountMissingStrategy: 'median_category',
  standardizeCategories: true,
  removeDuplicates: true,
  outlierStrategy: 'drop_unreviewed_only',
  keptOutlierIds: {},
};

export function parseIsoDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Match YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }

  // Match DD/MM/YYYY or MM/DD/YYYY fallback cleanly via Date.parse when unambiguous
  const slashMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    // Prefer DD/MM/YYYY if first > 12, else MM/DD/YYYY
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getUTCFullYear();
  const m = parsed.getUTCMonth() + 1;
  const d = parsed.getUTCDate();
  if (y < 1990 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parsePositiveAmount(raw: string): { value: number | null; isMissing: boolean; isInvalid: boolean } {
  const cleaned = raw.replace(/[$,\s₹]/g, '').replace(/^(NPR|Rs\.?)/i, '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'na' || cleaned.toLowerCase() === 'n/a' || cleaned.toLowerCase() === 'null') {
    return { value: null, isMissing: true, isInvalid: false };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) {
    return { value: null, isMissing: false, isInvalid: true };
  }
  return { value: num, isMissing: false, isInvalid: false };
}

export function standardizeCategoryName(raw: string): string {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return 'uncategorized';
  return CATEGORY_SYNONYMS[normalized] ?? normalized;
}

export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function auditRawDataset(rows: RawExpenseRow[]): DatasetAudit {
  let validDateCount = 0;
  let missingDateCount = 0;
  let missingAmountCount = 0;
  let missingCategoryCount = 0;
  let invalidAmountCount = 0;
  const rawCategoriesSet = new Set<string>();
  const monthsSet = new Set<string>();
  let minDate: string | null = null;
  let maxDate: string | null = null;

  const seenFingerprints = new Set<string>();
  let duplicateCount = 0;

  for (const r of rows) {
    const iso = parseIsoDate(r.date);
    if (iso) {
      validDateCount++;
      monthsSet.add(iso.slice(0, 7));
      if (!minDate || iso < minDate) minDate = iso;
      if (!maxDate || iso > maxDate) maxDate = iso;
    } else {
      missingDateCount++;
    }

    const amt = parsePositiveAmount(r.amount);
    if (amt.isMissing) missingAmountCount++;
    if (amt.isInvalid) invalidAmountCount++;

    const rawCat = r.category.trim();
    if (!rawCat) {
      missingCategoryCount++;
    } else {
      rawCategoriesSet.add(rawCat);
    }

    const fp = `${iso ?? r.date.trim()}|${amt.value ?? r.amount.trim()}|${standardizeCategoryName(rawCat)}|${r.description.trim().toLowerCase()}`;
    if (seenFingerprints.has(fp)) {
      duplicateCount++;
    } else {
      seenFingerprints.add(fp);
    }
  }

  return {
    totalRows: rows.length,
    validDateCount,
    missingDateCount,
    missingAmountCount,
    missingCategoryCount,
    invalidAmountCount,
    duplicateCount,
    distinctRawCategories: Array.from(rawCategoriesSet).sort(),
    monthSpanCount: monthsSet.size,
    minDate,
    maxDate,
    meetsMinRows: rows.length >= 1000,
    meetsMinMonths: monthsSet.size >= 24,
  };
}

function csvEscape(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function cleanExpenseDataset(rows: RawExpenseRow[], config: CleaningConfig): CleaningResult {
  const audit = auditRawDataset(rows);
  const droppedCounts = {
    invalidDates: 0,
    missingAmounts: 0,
    imputedAmounts: 0,
    missingCategories: 0,
    duplicates: 0,
    outliersRemoved: 0,
  };

  const categoryMappingCounter = new Map<string, CategoryMappingStat>();

  // Pass 1: parse dates, categories, and compute category medians for imputation if enabled
  interface IntermediateRow {
    rowIndex: number;
    date: string;
    yearMonth: string;
    dayOfWeek: number;
    dayName: string;
    amount: number | null;
    wasMissingOrInvalidAmount: boolean;
    category: string;
    rawCategory: string;
    description: string;
    paymentMode: string;
  }

  const stage1: IntermediateRow[] = [];
  const amountsByCategory = new Map<string, number[]>();

  for (const r of rows) {
    const isoDate = parseIsoDate(r.date);
    if (!isoDate) {
      if (config.dropMissingDates) {
        droppedCounts.invalidDates++;
        continue;
      } else {
        droppedCounts.invalidDates++;
        continue;
      }
    }

    const rawCatTrimmed = r.category.trim();
    if (!rawCatTrimmed) {
      droppedCounts.missingCategories++;
      continue;
    }

    const normalizedCategory = config.standardizeCategories
      ? standardizeCategoryName(rawCatTrimmed)
      : rawCatTrimmed;

    const mapKey = `${rawCatTrimmed}=>${normalizedCategory}`;
    const existingMap = categoryMappingCounter.get(mapKey);
    if (existingMap) {
      existingMap.count++;
    } else {
      categoryMappingCounter.set(mapKey, {
        rawCategory: rawCatTrimmed,
        normalizedCategory,
        count: 1,
      });
    }

    const amt = parsePositiveAmount(r.amount);
    if (amt.isInvalid) {
      droppedCounts.missingAmounts++;
      continue;
    }

    if (amt.value !== null) {
      const list = amountsByCategory.get(normalizedCategory) ?? [];
      list.push(amt.value);
      amountsByCategory.set(normalizedCategory, list);
    }

    const d = new Date(`${isoDate}T00:00:00Z`);
    const dayOfWeek = d.getUTCDay();

    stage1.push({
      rowIndex: r.rowIndex,
      date: isoDate,
      yearMonth: isoDate.slice(0, 7),
      dayOfWeek,
      dayName: DAY_NAMES[dayOfWeek],
      amount: amt.value,
      wasMissingOrInvalidAmount: amt.value === null,
      category: normalizedCategory,
      rawCategory: rawCatTrimmed,
      description: r.description.trim() || 'Expense entry',
      paymentMode: r.paymentMode.trim() || 'Unspecified',
    });
  }

  // Compute medians per category
  const medianByCategory = new Map<string, number>();
  for (const [cat, vals] of amountsByCategory.entries()) {
    const sorted = [...vals].sort((a, b) => a - b);
    medianByCategory.set(cat, Math.round(quantile(sorted, 0.5)));
  }

  // Pass 2: Handle missing amounts & deduplication
  const seenDuplicates = new Set<string>();
  const stage2: CleanExpenseRow[] = [];

  for (const row of stage1) {
    let finalAmount = row.amount;
    let wasImputed = false;

    if (finalAmount === null) {
      if (config.amountMissingStrategy === 'median_category') {
        const med = medianByCategory.get(row.category);
        if (med && med > 0) {
          finalAmount = med;
          wasImputed = true;
          droppedCounts.imputedAmounts++;
        } else {
          droppedCounts.missingAmounts++;
          continue;
        }
      } else {
        droppedCounts.missingAmounts++;
        continue;
      }
    }

    if (config.removeDuplicates) {
      const fp = `${row.date}|${finalAmount}|${row.category.toLowerCase()}|${row.description.toLowerCase()}`;
      if (seenDuplicates.has(fp)) {
        droppedCounts.duplicates++;
        continue;
      }
      seenDuplicates.add(fp);
    }

    stage2.push({
      id: `tx_${row.rowIndex}`,
      rowIndex: row.rowIndex,
      date: row.date,
      yearMonth: row.yearMonth,
      dayOfWeek: row.dayOfWeek,
      dayName: row.dayName,
      amount: finalAmount,
      category: row.category,
      rawCategory: row.rawCategory,
      description: row.description,
      paymentMode: row.paymentMode,
      isOutlier: false,
      outlierReason: null,
      isLegitimateHint: false,
      wasImputedAmount: wasImputed,
    });
  }

  // Pass 3: IQR Outlier Detection per Category
  const statsByCat = new Map<
    string,
    { q1: number; q3: number; iqr: number; lowerFence: number; upperFence: number }
  >();
  const groupedAmounts = new Map<string, number[]>();
  for (const r of stage2) {
    const arr = groupedAmounts.get(r.category) ?? [];
    arr.push(r.amount);
    groupedAmounts.set(r.category, arr);
  }
  for (const [cat, vals] of groupedAmounts.entries()) {
    const sorted = [...vals].sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    statsByCat.set(cat, {
      q1,
      q3,
      iqr,
      lowerFence: q1 - 1.5 * iqr,
      upperFence: q3 + 1.5 * iqr,
    });
  }

  const outliers: OutlierSummary[] = [];
  const cleanedRows: CleanExpenseRow[] = [];

  for (const row of stage2) {
    const st = statsByCat.get(row.category);
    const isHighOutlier = st ? row.amount > st.upperFence && st.iqr > 0 : false;
    const isLowOutlier = st ? row.amount < st.lowerFence && st.iqr > 0 : false;

    if (isHighOutlier || isLowOutlier) {
      const descLower = row.description.toLowerCase();
      const looksLikeError =
        descLower.includes('typo') ||
        descLower.includes('erroneous') ||
        descLower.includes('extra zero') ||
        descLower.includes('duplicate swipe');
      const isLegitimateHint = !looksLikeError;
      const userOverride = config.keptOutlierIds[row.id];
      const defaultKeep = config.outlierStrategy === 'flag_only' ? true : config.outlierStrategy === 'drop_all_flagged' ? false : isLegitimateHint;
      const isKept = userOverride !== undefined ? userOverride : defaultKeep;

      row.isOutlier = true;
      row.isLegitimateHint = isLegitimateHint;
      row.outlierReason = st
        ? `Exceeds IQR upper fence (${Math.round(st.upperFence).toLocaleString()})`
        : 'Flagged by IQR fence';

      if (st) {
        outliers.push({
          rowId: row.id,
          date: row.date,
          category: row.category,
          amount: row.amount,
          q1: st.q1,
          q3: st.q3,
          iqr: st.iqr,
          lowerFence: st.lowerFence,
          upperFence: st.upperFence,
          description: row.description,
          isLegitimateHint,
          isKept,
        });
      }

      if (!isKept) {
        droppedCounts.outliersRemoved++;
        continue;
      }
    }

    cleanedRows.push(row);
  }

  // Sort chronologically
  cleanedRows.sort((a, b) => a.date.localeCompare(b.date) || a.rowIndex - b.rowIndex);
  outliers.sort((a, b) => b.amount - a.amount);

  const monthSet = new Set(cleanedRows.map((r) => r.yearMonth));

  const csvLines = [
    'id,date,year_month,category,amount,description,payment_mode,is_outlier,was_imputed',
    ...cleanedRows.map((r) =>
      [
        csvEscape(r.id),
        csvEscape(r.date),
        csvEscape(r.yearMonth),
        csvEscape(r.category),
        r.amount,
        csvEscape(r.description),
        csvEscape(r.paymentMode),
        r.isOutlier ? 'true' : 'false',
        r.wasImputedAmount ? 'true' : 'false',
      ].join(','),
    ),
  ];

  const categoryMappings = Array.from(categoryMappingCounter.values()).sort(
    (a, b) => b.count - a.count || a.rawCategory.localeCompare(b.rawCategory),
  );

  return {
    audit,
    cleanedRows,
    outliers,
    droppedCounts,
    categoryMappings,
    cleanMonthSpan: monthSet.size,
    cleanCsvText: csvLines.join('\n'),
  };
}
