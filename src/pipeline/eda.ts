import { quantile } from './cleaning';
import {
  BoxplotStat,
  CategoryTotal,
  CleanExpenseRow,
  DayOfWeekStat,
  EdaSummary,
  MonthlyTotal,
} from './types';

const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function generateMonthSequence(minMonth: string, maxMonth: string): string[] {
  const [y1, m1] = minMonth.split('-').map(Number);
  const [y2, m2] = maxMonth.split('-').map(Number);
  if (!y1 || !m1 || !y2 || !m2) return [];
  const result: string[] = [];
  let y = y1;
  let m = m1;
  while (y < y2 || (y === y2 && m <= m2)) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return result;
}

export function computeEdaSummary(rows: CleanExpenseRow[]): EdaSummary {
  if (rows.length === 0) {
    return {
      totalSpend: 0,
      avgMonthlySpend: 0,
      medianTransaction: 0,
      transactionCount: 0,
      monthCount: 0,
      topCategory: null,
      categoryTotals: [],
      top5Categories: [],
      monthlyTotals: [],
      heatmap: { months: [], categories: [], values: {}, maxValue: 0 },
      dayOfWeekStats: DAY_LABELS.map((dayName, dayIndex) => ({
        dayIndex,
        dayName,
        total: 0,
        averageTransaction: 0,
        count: 0,
      })),
      boxplots: [],
    };
  }

  let totalSpend = 0;
  const allAmounts: number[] = [];
  const catMap = new Map<string, { total: number; count: number; amounts: number[] }>();
  const monthMap = new Map<string, { total: number; count: number }>();
  const catMonthMap: Record<string, Record<string, number>> = {};
  const dowTotals = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }));

  let minMonth = rows[0].yearMonth;
  let maxMonth = rows[0].yearMonth;

  for (const r of rows) {
    totalSpend += r.amount;
    allAmounts.push(r.amount);
    if (r.yearMonth < minMonth) minMonth = r.yearMonth;
    if (r.yearMonth > maxMonth) maxMonth = r.yearMonth;

    const c = catMap.get(r.category) ?? { total: 0, count: 0, amounts: [] };
    c.total += r.amount;
    c.count += 1;
    c.amounts.push(r.amount);
    catMap.set(r.category, c);

    const m = monthMap.get(r.yearMonth) ?? { total: 0, count: 0 };
    m.total += r.amount;
    m.count += 1;
    monthMap.set(r.yearMonth, m);

    if (!catMonthMap[r.category]) catMonthMap[r.category] = {};
    catMonthMap[r.category][r.yearMonth] = (catMonthMap[r.category][r.yearMonth] ?? 0) + r.amount;

    dowTotals[r.dayOfWeek].total += r.amount;
    dowTotals[r.dayOfWeek].count += 1;
  }

  const allMonths = generateMonthSequence(minMonth, maxMonth);
  const monthCount = Math.max(1, allMonths.length);

  allAmounts.sort((a, b) => a - b);
  const medianTransaction = quantile(allAmounts, 0.5);

  const categoryTotals: CategoryTotal[] = Array.from(catMap.entries())
    .map(([category, data]) => ({
      category,
      total: data.total,
      sharePercent: totalSpend > 0 ? (data.total / totalSpend) * 100 : 0,
      count: data.count,
      monthlyAverage: data.total / monthCount,
    }))
    .sort((a, b) => b.total - a.total);

  const monthLookup = new Map<string, number>();
  for (const ym of allMonths) {
    monthLookup.set(ym, monthMap.get(ym)?.total ?? 0);
  }

  const monthlyTotals: MonthlyTotal[] = allMonths.map((ym, idx) => {
    const entry = monthMap.get(ym) ?? { total: 0, count: 0 };
    const prevMonthTotal = idx > 0 ? monthLookup.get(allMonths[idx - 1]) ?? null : null;
    const [yr, mo] = ym.split('-');
    const prevYearYm = `${Number(yr) - 1}-${mo}`;
    const prevYearTotal = monthLookup.has(prevYearYm) ? monthLookup.get(prevYearYm)! : null;

    return {
      yearMonth: ym,
      total: entry.total,
      count: entry.count,
      momChangePercent:
        prevMonthTotal !== null && prevMonthTotal > 0
          ? ((entry.total - prevMonthTotal) / prevMonthTotal) * 100
          : null,
      yoyChangePercent:
        prevYearTotal !== null && prevYearTotal > 0
          ? ((entry.total - prevYearTotal) / prevYearTotal) * 100
          : null,
    };
  });

  const sortedCategories = categoryTotals.map((c) => c.category);
  let maxHeatmapVal = 0;
  for (const cat of sortedCategories) {
    for (const ym of allMonths) {
      const val = catMonthMap[cat]?.[ym] ?? 0;
      if (val > maxHeatmapVal) maxHeatmapVal = val;
    }
  }

  const dayOfWeekStats: DayOfWeekStat[] = dowTotals.map((d, idx) => ({
    dayIndex: idx,
    dayName: DAY_LABELS[idx],
    total: d.total,
    averageTransaction: d.count > 0 ? d.total / d.count : 0,
    count: d.count,
  }));

  const boxplots: BoxplotStat[] = sortedCategories.map((cat) => {
    const sorted = [...(catMap.get(cat)?.amounts ?? [])].sort((a, b) => a - b);
    const min = sorted[0] ?? 0;
    const max = sorted[sorted.length - 1] ?? 0;
    const q1 = quantile(sorted, 0.25);
    const median = quantile(sorted, 0.5);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const upperFence = q3 + 1.5 * iqr;
    const lowerFence = q1 - 1.5 * iqr;
    const outlierCount = sorted.filter((v) => v > upperFence || v < lowerFence).length;
    return {
      category: cat,
      min,
      q1,
      median,
      q3,
      max,
      iqr,
      upperFence,
      outlierCount,
    };
  });

  return {
    totalSpend,
    avgMonthlySpend: totalSpend / monthCount,
    medianTransaction,
    transactionCount: rows.length,
    monthCount,
    topCategory: categoryTotals[0] ?? null,
    categoryTotals,
    top5Categories: categoryTotals.slice(0, 5),
    monthlyTotals,
    heatmap: {
      months: allMonths,
      categories: sortedCategories,
      values: catMonthMap,
      maxValue: maxHeatmapVal,
    },
    dayOfWeekStats,
    boxplots,
  };
}
