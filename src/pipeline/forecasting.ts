import { quantile } from './cleaning';
import { generateMonthSequence } from './eda';
import {
  CategoryForecastSummary,
  CleanExpenseRow,
  ForecastConfig,
  ForecastPoint,
  ForecastResult,
  ModelEvaluation,
} from './types';

function addMonths(yearMonth: string, offset: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const total = y * 12 + (m - 1) + offset;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export function computeErrorMetrics(actuals: number[], predicted: number[]): {
  mae: number;
  rmse: number;
  r2: number;
} {
  const n = Math.min(actuals.length, predicted.length);
  if (n === 0) return { mae: 0, rmse: 0, r2: 0 };

  let absSum = 0;
  let sqSum = 0;
  let actualSum = 0;
  for (let i = 0; i < n; i++) {
    const err = actuals[i] - predicted[i];
    absSum += Math.abs(err);
    sqSum += err * err;
    actualSum += actuals[i];
  }
  const mae = absSum / n;
  const rmse = Math.sqrt(sqSum / n);
  const meanActual = actualSum / n;

  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const diff = actuals[i] - meanActual;
    ssTot += diff * diff;
  }
  const r2 = ssTot > 1e-9 ? 1 - sqSum / ssTot : 0;
  return { mae, rmse, r2 };
}

/**
 * Solves (X^T X + lambda I) beta = X^T y via Gaussian elimination with partial pivoting.
 */
function solveRidgeRegression(X: number[][], y: number[], ridgeLambda = 1e-3): number[] {
  const n = X.length;
  const p = X[0]?.length ?? 0;
  if (n === 0 || p === 0) return [];

  const XtX: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  const Xty: number[] = Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      Xty[j] += X[i][j] * y[i];
      for (let k = 0; k < p; k++) {
        XtX[j][k] += X[i][j] * X[i][k];
      }
    }
  }

  for (let j = 1; j < p; j++) {
    XtX[j][j] += ridgeLambda;
  }

  // Augment matrix [XtX | Xty]
  const aug = XtX.map((row, idx) => [...row, Xty[idx]]);

  for (let col = 0; col < p; col++) {
    let maxRow = col;
    for (let r = col + 1; r < p; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[maxRow][col])) {
        maxRow = r;
      }
    }
    const tmp = aug[col];
    aug[col] = aug[maxRow];
    aug[maxRow] = tmp;

    const pivot = Math.abs(aug[col][col]) < 1e-12 ? 1e-12 : aug[col][col];
    for (let r = col + 1; r < p; r++) {
      const factor = aug[r][col] / pivot;
      for (let k = col; k <= p; k++) {
        aug[r][k] -= factor * aug[col][k];
      }
    }
  }

  const beta = Array(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    let sum = aug[i][p];
    for (let j = i + 1; j < p; j++) {
      sum -= aug[i][j] * beta[j];
    }
    const diag = Math.abs(aug[i][i]) < 1e-12 ? 1e-12 : aug[i][i];
    beta[i] = sum / diag;
  }
  return beta;
}

function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function buildRegressionFeatures(series: number[], t: number, monthNum1To12: number): number[] {
  const lag1 = t >= 1 ? series[t - 1] : series[0];
  const lag2 = t >= 2 ? series[t - 2] : lag1;
  const lag3 = t >= 3 ? series[t - 3] : lag2;
  const rolling3 = (lag1 + lag2 + lag3) / 3;
  const angle = (2 * Math.PI * (monthNum1To12 - 1)) / 12;
  return [1, t, Math.sin(angle), Math.cos(angle), lag1, lag2, rolling3];
}

function runSingleSeriesModels(
  months: string[],
  values: number[],
  testCount: number,
  horizonCount: number,
): {
  splitIndex: number;
  models: ModelEvaluation[];
  bestModelId: ModelEvaluation['modelId'];
} {
  const n = values.length;
  const effectiveTestCount = Math.max(1, Math.min(testCount, Math.max(1, n - 6)));
  const splitIndex = Math.max(3, n - effectiveTestCount);

  const trainVals = values.slice(0, splitIndex);
  const testVals = values.slice(splitIndex);
  const testMonths = months.slice(splitIndex);
  const lastMonth = months[n - 1];
  const futureMonths = Array.from({ length: horizonCount }, (_, i) => addMonths(lastMonth, i + 1));

  // Model 1: Moving Average Baseline (3-month rolling window)
  const maWindow = Math.min(3, trainVals.length);
  const trainMaStd = (() => {
    const errs: number[] = [];
    for (let i = maWindow; i < trainVals.length; i++) {
      const avg = trainVals.slice(i - maWindow, i).reduce((a, b) => a + b, 0) / maWindow;
      errs.push(trainVals[i] - avg);
    }
    if (errs.length === 0) return 0;
    const mean = errs.reduce((a, b) => a + b, 0) / errs.length;
    return Math.sqrt(errs.reduce((a, b) => a + (b - mean) ** 2, 0) / errs.length);
  })();

  const maTestPreds: ForecastPoint[] = [];
  const maRollingTrain = [...trainVals];
  for (let i = 0; i < testMonths.length; i++) {
    const windowSlice = maRollingTrain.slice(-maWindow);
    const pred = Math.max(0, windowSlice.reduce((a, b) => a + b, 0) / windowSlice.length);
    const margin = 1.96 * trainMaStd * Math.sqrt(i + 1);
    maTestPreds.push({
      yearMonth: testMonths[i],
      predicted: pred,
      lower95: Math.max(0, pred - margin),
      upper95: pred + margin,
    });
    maRollingTrain.push(pred);
  }

  // Refit MA on full history for future forecast
  const maFullHistory = [...values];
  const maFuture: ForecastPoint[] = [];
  for (let h = 0; h < horizonCount; h++) {
    const windowSlice = maFullHistory.slice(-maWindow);
    const pred = Math.max(0, windowSlice.reduce((a, b) => a + b, 0) / windowSlice.length);
    const margin = 1.96 * trainMaStd * Math.sqrt(h + 1);
    maFuture.push({
      yearMonth: futureMonths[h],
      predicted: pred,
      lower95: Math.max(0, pred - margin),
      upper95: pred + margin,
    });
    maFullHistory.push(pred);
  }
  const maMetrics = computeErrorMetrics(
    testVals,
    maTestPreds.map((p) => p.predicted),
  );

  // Model 2: Linear Regression (trend + seasonal harmonics + lag-1, lag-2, rolling-3)
  const fitLinearModel = (series: number[], monthList: string[]) => {
    const startT = Math.min(3, Math.max(0, series.length - 4));
    const X: number[][] = [];
    const y: number[] = [];
    for (let t = startT; t < series.length; t++) {
      const mNum = Number(monthList[t].split('-')[1]);
      X.push(buildRegressionFeatures(series, t, mNum));
      y.push(series[t]);
    }
    const beta = solveRidgeRegression(X, y, 1e-2);
    const residuals = X.map((row, idx) => y[idx] - dot(row, beta));
    const resStd =
      residuals.length > 1
        ? Math.sqrt(residuals.reduce((acc, r) => acc + r * r, 0) / Math.max(1, residuals.length - 1))
        : 0;
    return { beta, resStd };
  };

  const lrTrainFit = fitLinearModel(trainVals, months.slice(0, splitIndex));
  const lrSimSeries = [...trainVals];
  const lrTestPreds: ForecastPoint[] = [];
  for (let i = 0; i < testMonths.length; i++) {
    const t = splitIndex + i;
    const mNum = Number(testMonths[i].split('-')[1]);
    const feats = buildRegressionFeatures(lrSimSeries, t, mNum);
    const pred = Math.max(0, dot(feats, lrTrainFit.beta));
    const margin = 1.96 * lrTrainFit.resStd * Math.sqrt(1 + i * 0.25);
    lrTestPreds.push({
      yearMonth: testMonths[i],
      predicted: pred,
      lower95: Math.max(0, pred - margin),
      upper95: pred + margin,
    });
    lrSimSeries.push(pred);
  }

  const lrFullFit = fitLinearModel(values, months);
  const lrFullSim = [...values];
  const lrFuture: ForecastPoint[] = [];
  for (let h = 0; h < horizonCount; h++) {
    const t = n + h;
    const mNum = Number(futureMonths[h].split('-')[1]);
    const feats = buildRegressionFeatures(lrFullSim, t, mNum);
    const pred = Math.max(0, dot(feats, lrFullFit.beta));
    const margin = 1.96 * lrFullFit.resStd * Math.sqrt(1 + h * 0.25);
    lrFuture.push({
      yearMonth: futureMonths[h],
      predicted: pred,
      lower95: Math.max(0, pred - margin),
      upper95: pred + margin,
    });
    lrFullSim.push(pred);
  }
  const lrMetrics = computeErrorMetrics(
    testVals,
    lrTestPreds.map((p) => p.predicted),
  );

  // Model 3: Holt-Winters Additive Seasonal Smoothing (or Holt Linear if < 24 months)
  const fitHoltWinters = (series: number[]) => {
    const seasonLen = 12;
    const useSeasonal = series.length >= 24;

    const alphaGrid = [0.15, 0.25, 0.4];
    const betaGrid = [0.02, 0.08];
    const gammaGrid = useSeasonal ? [0.05, 0.15] : [0];

    let bestParams = { alpha: 0.2, beta: 0.05, gamma: useSeasonal ? 0.1 : 0 };
    let bestSse = Number.POSITIVE_INFINITY;
    let bestResidualStd = 0;
    let bestState = { level: series[0] ?? 0, trend: 0, seasonals: Array(seasonLen).fill(0) };

    for (const alpha of alphaGrid) {
      for (const beta of betaGrid) {
        for (const gamma of gammaGrid) {
          let level: number;
          let trend: number;
          const seasonals = Array(seasonLen).fill(0);

          if (useSeasonal) {
            const firstYearAvg = series.slice(0, seasonLen).reduce((a, b) => a + b, 0) / seasonLen;
            const secondYearAvg =
              series.slice(seasonLen, seasonLen * 2).reduce((a, b) => a + b, 0) / seasonLen;
            level = firstYearAvg;
            trend = (secondYearAvg - firstYearAvg) / seasonLen;
            // Average seasonal deviations across available full years for robustness against single-month spikes
            const yearsAvailable = Math.floor(series.length / seasonLen);
            for (let m = 0; m < seasonLen; m++) {
              const yearDevs: number[] = [];
              for (let y = 0; y < yearsAvailable; y++) {
                const yrSlice = series.slice(y * seasonLen, (y + 1) * seasonLen);
                const yrAvg = yrSlice.reduce((a, b) => a + b, 0) / seasonLen;
                yearDevs.push(series[y * seasonLen + m] - yrAvg);
              }
              yearDevs.sort((a, b) => a - b);
              seasonals[m] = quantile(yearDevs, 0.5);
            }
          } else {
            level = series[0] ?? 0;
            trend = series.length > 1 ? (series[series.length - 1] - series[0]) / (series.length - 1) : 0;
          }

          let sse = 0;
          let count = 0;
          const startIdx = useSeasonal ? seasonLen : 1;

          for (let t = 0; t < series.length; t++) {
            const sIdx = t % seasonLen;
            const prevLevel = level;
            const prevSeason = useSeasonal ? seasonals[sIdx] : 0;
            const forecast = prevLevel + trend + prevSeason;

            if (t >= startIdx) {
              const err = series[t] - forecast;
              sse += err * err;
              count++;
            }

            level = alpha * (series[t] - prevSeason) + (1 - alpha) * (prevLevel + trend);
            trend = beta * (level - prevLevel) + (1 - beta) * trend;
            if (useSeasonal) {
              seasonals[sIdx] = gamma * (series[t] - level) + (1 - gamma) * prevSeason;
            }
          }

          if (sse < bestSse) {
            bestSse = sse;
            bestParams = { alpha, beta, gamma };
            bestResidualStd = count > 1 ? Math.sqrt(sse / Math.max(1, count - 1)) : 0;
            bestState = { level, trend, seasonals: [...seasonals] };
          }
        }
      }
    }

    return { ...bestParams, residualStd: bestResidualStd, state: bestState, useSeasonal };
  };

  const hwTrainFit = fitHoltWinters(trainVals);
  const hwTestPreds: ForecastPoint[] = testMonths.map((ym, i) => {
    const step = i + 1;
    const t = splitIndex + i;
    const seasonComponent = hwTrainFit.useSeasonal ? hwTrainFit.state.seasonals[t % 12] : 0;
    const pred = Math.max(0, hwTrainFit.state.level + step * hwTrainFit.state.trend + seasonComponent);
    const margin = 1.96 * hwTrainFit.residualStd * Math.sqrt(step);
    return {
      yearMonth: ym,
      predicted: pred,
      lower95: Math.max(0, pred - margin),
      upper95: pred + margin,
    };
  });

  const hwFullFit = fitHoltWinters(values);
  const hwFuture: ForecastPoint[] = futureMonths.map((ym, i) => {
    const step = i + 1;
    const t = n + i;
    const seasonComponent = hwFullFit.useSeasonal ? hwFullFit.state.seasonals[t % 12] : 0;
    const pred = Math.max(0, hwFullFit.state.level + step * hwFullFit.state.trend + seasonComponent);
    const margin = 1.96 * hwFullFit.residualStd * Math.sqrt(step);
    return {
      yearMonth: ym,
      predicted: pred,
      lower95: Math.max(0, pred - margin),
      upper95: pred + margin,
    };
  });

  const hwMetrics = computeErrorMetrics(
    testVals,
    hwTestPreds.map((p) => p.predicted),
  );

  const models: ModelEvaluation[] = [
    {
      modelId: 'naive_ma',
      modelName: 'Moving Average (Baseline)',
      description: '3-month rolling average baseline; benchmark that ML and time-series models aim to beat.',
      mae: maMetrics.mae,
      rmse: maMetrics.rmse,
      r2: maMetrics.r2,
      testPredictions: maTestPreds,
      futureForecasts: maFuture,
    },
    {
      modelId: 'linear_regression',
      modelName: 'Linear Regression (OLS + Lags)',
      description: 'OLS regression trained on time index, seasonal harmonics, lag-1, lag-2, and 3-month rolling mean.',
      mae: lrMetrics.mae,
      rmse: lrMetrics.rmse,
      r2: lrMetrics.r2,
      testPredictions: lrTestPreds,
      futureForecasts: lrFuture,
    },
    {
      modelId: 'holt_winters',
      modelName: 'Holt-Winters Seasonal',
      description: 'Additive trend and 12-month seasonal exponential smoothing with 95% confidence bounds.',
      mae: hwMetrics.mae,
      rmse: hwMetrics.rmse,
      r2: hwMetrics.r2,
      testPredictions: hwTestPreds,
      futureForecasts: hwFuture,
    },
  ];

  // Select best model by lowest RMSE on chronological holdout test set
  let best = models[0];
  for (const m of models) {
    if (m.rmse < best.rmse) best = m;
  }

  return {
    splitIndex,
    models,
    bestModelId: best.modelId,
  };
}

export function runForecastPipeline(rows: CleanExpenseRow[], config: ForecastConfig): ForecastResult {
  if (rows.length === 0) {
    return {
      targetLabel: 'Total Monthly Spending',
      allMonths: [],
      actualSeries: [],
      splitIndex: 0,
      trainCount: 0,
      testCount: 0,
      horizonCount: config.horizonMonths,
      models: [],
      bestModelId: 'linear_regression',
      categoryForecasts: [],
    };
  }

  let minMonth = rows[0].yearMonth;
  let maxMonth = rows[0].yearMonth;
  const totalByMonth = new Map<string, number>();
  const categoryTotals = new Map<string, number>();
  const categoryByMonth = new Map<string, Map<string, number>>();

  for (const r of rows) {
    if (r.yearMonth < minMonth) minMonth = r.yearMonth;
    if (r.yearMonth > maxMonth) maxMonth = r.yearMonth;

    totalByMonth.set(r.yearMonth, (totalByMonth.get(r.yearMonth) ?? 0) + r.amount);
    categoryTotals.set(r.category, (categoryTotals.get(r.category) ?? 0) + r.amount);

    const catMap = categoryByMonth.get(r.category) ?? new Map<string, number>();
    catMap.set(r.yearMonth, (catMap.get(r.yearMonth) ?? 0) + r.amount);
    categoryByMonth.set(r.category, catMap);
  }

  const allMonths = generateMonthSequence(minMonth, maxMonth);
  const sortedCategories = Array.from(categoryTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cat]) => cat);

  const buildSeriesForTarget = (target: string): number[] => {
    if (target === 'total') {
      return allMonths.map((ym) => totalByMonth.get(ym) ?? 0);
    }
    const catMap = categoryByMonth.get(target);
    return allMonths.map((ym) => catMap?.get(ym) ?? 0);
  };

  const selectedTarget =
    config.targetSeries === 'total' || sortedCategories.includes(config.targetSeries)
      ? config.targetSeries
      : 'total';

  const targetSeries = buildSeriesForTarget(selectedTarget);
  const mainRun = runSingleSeriesModels(allMonths, targetSeries, config.testMonths, config.horizonMonths);

  // Per-category forecasts (all categories so Budget Advisory covers every category cleanly)
  const categoryForecasts: CategoryForecastSummary[] = sortedCategories.map((cat) => {
    const vals = buildSeriesForTarget(cat);
    const run = runSingleSeriesModels(allMonths, vals, config.testMonths, config.horizonMonths);
    const bestModel = run.models.find((m) => m.modelId === run.bestModelId) ?? run.models[0];
    const sortedVals = [...vals].sort((a, b) => a - b);
    const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    const percentile75 = quantile(sortedVals, 0.75);

    return {
      category: cat,
      historicalMean: mean,
      percentile75,
      lastMonthActual: vals[vals.length - 1] ?? 0,
      bestModelId: bestModel.modelId,
      bestModelName: bestModel.modelName,
      nextMonthPredicted: bestModel.futureForecasts[0]?.predicted ?? mean,
      horizonForecasts: bestModel.futureForecasts,
    };
  });

  return {
    targetLabel: selectedTarget === 'total' ? 'Total Monthly Spending' : selectedTarget,
    allMonths,
    actualSeries: allMonths.map((ym, idx) => ({ yearMonth: ym, actual: targetSeries[idx] })),
    splitIndex: mainRun.splitIndex,
    trainCount: mainRun.splitIndex,
    testCount: allMonths.length - mainRun.splitIndex,
    horizonCount: config.horizonMonths,
    models: mainRun.models,
    bestModelId: mainRun.bestModelId,
    categoryForecasts,
  };
}
