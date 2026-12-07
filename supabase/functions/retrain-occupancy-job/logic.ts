export interface DailyMetric {
  dayIndex: number; // 0, 1, 2, ... relatif terhadap hari pertama histori
  bookings: number;
  revenue: number;
}

export interface LinearRegressionModel {
  intercept: number;
  slope: number;
}

/**
 * Menghitung Ordinary Least Squares (OLS) y = intercept + slope * x.
 * Jika data < 2 titik atau varians x = 0, kembalikan rata-rata y dengan slope = 0.
 */
export function fitLinearRegression(points: Array<{ x: number; y: number }>): LinearRegressionModel {
  if (points.length === 0) {
    return { intercept: 0, slope: 0 };
  }
  if (points.length === 1) {
    return { intercept: Math.max(0, points[0].y), slope: 0 };
  }

  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    num += dx * (p.y - meanY);
    den += dx * dx;
  }

  if (den === 0) {
    return { intercept: Math.max(0, meanY), slope: 0 };
  }

  const slope = num / den;
  const intercept = meanY - slope * meanX;
  return { intercept, slope };
}

export function predictNonNegative(model: LinearRegressionModel, x: number): number {
  const raw = model.intercept + model.slope * x;
  return Math.max(0, Math.round(raw * 100) / 100);
}

export function buildForecastSeries(
  history: DailyMetric[],
  horizonDays: number,
  startDateUtc: Date,
): Array<{
  predict_date: string;
  predicted_bookings: number;
  predicted_revenue: number;
}> {
  const bookingModel = fitLinearRegression(
    history.map((h) => ({ x: h.dayIndex, y: h.bookings })),
  );
  const revenueModel = fitLinearRegression(
    history.map((h) => ({ x: h.dayIndex, y: h.revenue })),
  );

  const lastDayIndex =
    history.length > 0 ? Math.max(...history.map((h) => h.dayIndex)) : 0;

  const result = [];
  for (let i = 1; i <= horizonDays; i++) {
    const targetDate = new Date(startDateUtc);
    targetDate.setUTCDate(targetDate.getUTCDate() + i);
    const x = lastDayIndex + i;

    result.push({
      predict_date: targetDate.toISOString().slice(0, 10),
      predicted_bookings: predictNonNegative(bookingModel, x),
      predicted_revenue: Math.round(predictNonNegative(revenueModel, x)),
    });
  }
  return result;
}
