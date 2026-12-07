import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBudgetAdvisory } from './advisory';
import {
  cleanExpenseDataset,
  DEFAULT_CLEANING_CONFIG,
  parseIsoDate,
  standardizeCategoryName,
} from './cleaning';
import { parseExpenseCsv } from './csvParser';
import { computeEdaSummary } from './eda';
import { computeErrorMetrics, runForecastPipeline } from './forecasting';
import { RawExpenseRow } from './types';

function makeDeterministicTestRows(monthsCount = 24): RawExpenseRow[] {
  const rows: RawExpenseRow[] = [];
  let rowIndex = 1;
  const startYear = 2024;
  const categories = ['Foods', 'Housing', 'Transport', 'Utilities', 'Entertainment'];

  for (let m = 0; m < monthsCount; m++) {
    const year = startYear + Math.floor(m / 12);
    const month = (m % 12) + 1;
    const ym = `${year}-${String(month).padStart(2, '0')}`;

    categories.forEach((cat, idx) => {
      const base = cat === 'Housing' ? 15000 : 1200 + idx * 450 + m * 35;
      rows.push({
        rowIndex: rowIndex++,
        date: `${ym}-${String(3 + idx * 4).padStart(2, '0')}`,
        amount: String(base),
        category: cat,
        description: `${cat} monthly entry`,
        paymentMode: 'Bank Transfer',
      });
      if (cat !== 'Housing') {
        rows.push({
          rowIndex: rowIndex++,
          date: `${ym}-${String(5 + idx * 4).padStart(2, '0')}`,
          amount: String(Math.round(base * 0.85)),
          category: cat.toLowerCase(),
          description: `${cat} mid-month entry`,
          paymentMode: 'Card',
        });
      }
    });
  }

  // Add one exact duplicate and one obvious typo outlier for cleaning tests
  rows.push({ ...rows[0], rowIndex: rowIndex++ });
  rows.push({
    rowIndex: rowIndex++,
    date: '2025-05-11',
    amount: '48500',
    category: 'food',
    description: 'Typo entry: coffee recorded with extra zero',
    paymentMode: 'Cash',
  });

  return rows;
}

test('empty dataset is handled safely across all pipeline stages without dummy fallback', () => {
  const cleaning = cleanExpenseDataset([], DEFAULT_CLEANING_CONFIG);
  assert.equal(cleaning.audit.totalRows, 0);
  assert.equal(cleaning.cleanedRows.length, 0);
  assert.equal(cleaning.outliers.length, 0);

  const eda = computeEdaSummary(cleaning.cleanedRows);
  assert.equal(eda.totalSpend, 0);
  assert.equal(eda.categoryTotals.length, 0);
  assert.equal(eda.monthlyTotals.length, 0);

  const forecast = runForecastPipeline(cleaning.cleanedRows, {
    targetSeries: 'total',
    testMonths: 6,
    horizonMonths: 3,
  });
  assert.equal(forecast.allMonths.length, 0);
  assert.equal(forecast.models.length, 0);

  const advisory = computeBudgetAdvisory(forecast.categoryForecasts, {}, 'NPR');
  assert.equal(advisory.items.length, 0);
  assert.equal(advisory.overspendingCount, 0);
});

test('cleaning pipeline standardizes categories, deduplicates, and respects IQR outlier review flags', () => {
  assert.equal(standardizeCategoryName(' Foods '), 'food');
  assert.equal(standardizeCategoryName('GROCERIES'), 'food');
  assert.equal(standardizeCategoryName('Apartment Rent'), 'housing');
  assert.equal(parseIsoDate('2025/04/09'), '2025-04-09');
  assert.equal(parseIsoDate('bad-date'), null);

  const raw = makeDeterministicTestRows(24);
  const defaultRes = cleanExpenseDataset(raw, DEFAULT_CLEANING_CONFIG);
  const keepAllRes = cleanExpenseDataset(raw, {
    ...DEFAULT_CLEANING_CONFIG,
    outlierStrategy: 'flag_only',
  });

  assert.equal(defaultRes.droppedCounts.duplicates, 1);
  assert.ok(
    keepAllRes.cleanedRows.length > defaultRes.cleanedRows.length,
    'Keeping all flagged outliers should yield more rows than dropping unreviewed outliers',
  );

  const typoOutlier = defaultRes.outliers.find((o) => !o.isKept);
  assert.ok(typoOutlier, 'Should flag and drop unreviewed typo outlier by default');
  const overrideRes = cleanExpenseDataset(raw, {
    ...DEFAULT_CLEANING_CONFIG,
    keptOutlierIds: { [typoOutlier.rowId]: true },
  });
  assert.equal(overrideRes.cleanedRows.length, defaultRes.cleanedRows.length + 1);
});

test('CSV parser handles BOM, standard expense schemas, and rejects missing required columns', () => {
  const validCsv = [
    '\uFEFFDate,Amount,Category,Description,Payment Mode',
    '2024-01-05,1200,Food,Lunch,Cash',
    '2024-01-06,15000,Rent,Monthly rent,Bank Transfer',
  ].join('\n');

  const parsed = parseExpenseCsv(validCsv);
  assert.equal(parsed.error, null);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.detectedColumns.date, 'Date');

  const invalidCsv = 'Item,Cost\nCoffee,250';
  const invalidParsed = parseExpenseCsv(invalidCsv);
  assert.ok(invalidParsed.error !== null);
  assert.equal(invalidParsed.rows.length, 0);
});

test('EDA summary accurately aggregates totals, MoM/YoY, heatmap, and boxplots', () => {
  const raw = makeDeterministicTestRows(24);
  const cleaned = cleanExpenseDataset(raw, DEFAULT_CLEANING_CONFIG);
  const eda = computeEdaSummary(cleaned.cleanedRows);

  assert.equal(eda.monthCount, 24);
  assert.ok(eda.totalSpend > 0);
  assert.equal(eda.top5Categories.length, 5);
  assert.equal(eda.monthlyTotals.length, 24);
  assert.equal(eda.monthlyTotals[0].momChangePercent, null);
  assert.ok(eda.monthlyTotals[1].momChangePercent !== null);
  assert.equal(eda.monthlyTotals[11].yoyChangePercent, null);
  assert.ok(eda.monthlyTotals[12].yoyChangePercent !== null);
  assert.equal(eda.dayOfWeekStats.length, 7);
  assert.ok(eda.boxplots.every((b) => b.min <= b.q1 && b.q1 <= b.median && b.median <= b.q3 && b.q3 <= b.max));
});

test('forecasting uses strict chronological split and evaluates all 3 models with honest metrics', () => {
  const raw = makeDeterministicTestRows(24);
  const cleaned = cleanExpenseDataset(raw, DEFAULT_CLEANING_CONFIG);
  const forecast = runForecastPipeline(cleaned.cleanedRows, {
    targetSeries: 'total',
    testMonths: 6,
    horizonMonths: 3,
  });

  assert.equal(forecast.trainCount, 18);
  assert.equal(forecast.testCount, 6);
  assert.equal(forecast.horizonCount, 3);
  assert.equal(forecast.models.length, 3);

  for (const m of forecast.models) {
    assert.equal(m.testPredictions.length, 6);
    assert.equal(m.futureForecasts.length, 3);
    assert.ok(Number.isFinite(m.mae) && m.mae >= 0);
    assert.ok(Number.isFinite(m.rmse) && m.rmse >= m.mae);
    assert.ok(Number.isFinite(m.r2));
  }

  const lastHistMonth = forecast.allMonths[forecast.allMonths.length - 1];
  assert.equal(lastHistMonth, '2025-12');
  assert.equal(forecast.models[0].futureForecasts[0].yearMonth, '2026-01');
  assert.equal(forecast.models[0].futureForecasts[2].yearMonth, '2026-03');

  const perfect = computeErrorMetrics([100, 200, 300], [100, 200, 300]);
  assert.equal(perfect.mae, 0);
  assert.equal(perfect.rmse, 0);
  assert.equal(perfect.r2, 1);
});

test('budget advisory ranks overspending categories and honors custom thresholds', () => {
  const advisory = computeBudgetAdvisory(
    [
      {
        category: 'food',
        historicalMean: 15000,
        percentile75: 16500,
        lastMonthActual: 17000,
        bestModelId: 'linear_regression',
        bestModelName: 'Linear Regression (OLS + Lags)',
        nextMonthPredicted: 18400,
        horizonForecasts: [],
      },
      {
        category: 'transport',
        historicalMean: 5500,
        percentile75: 6000,
        lastMonthActual: 5200,
        bestModelId: 'holt_winters',
        bestModelName: 'Holt-Winters Seasonal',
        nextMonthPredicted: 5400,
        horizonForecasts: [],
      },
    ],
    { food: 15000, transport: 6000 },
    'NPR',
  );

  assert.equal(advisory.overspendingCount, 1);
  assert.equal(advisory.overspendingRanked[0].category, 'food');
  assert.equal(advisory.overspendingRanked[0].deltaAmount, 3400);
  assert.ok(advisory.overspendingRanked[0].message.includes('reduce by about'));
  assert.equal(advisory.withinBudgetCount, 1);
});
