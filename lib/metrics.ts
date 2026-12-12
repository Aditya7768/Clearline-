import type { Trade } from "./types";

export interface MetricsSummary {
  totalTrades: number;
  closedTrades: number;
  wins: number;
  losses: number;
  breakEven: number;
  winRate: number | null; // 0..1, null when no wins/losses
  totalPnl: number;
  totalProfit: number;
  totalLoss: number;
  profitFactor: number | null; // null when totalLoss == 0 or totalTrades == 0
  averageR: number | null;
  expectancyR: number | null;
  maxDrawdownMoney: number;
  maxDrawdownPct: number | null;
  disciplineScore: number | null; // 0..1
  withinRulesCount: number;
  smallSample: boolean;
}

export interface EquityPoint {
  index: number;
  tradeId: string;
  label: string;
  timestamp: string;
  pnl: number;
  rMultiple: number;
  cumulativeMoney: number;
  cumulativeR: number;
}

export interface BreakdownRow {
  key: string;
  label: string;
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  totalPnl: number;
  totalR: number;
}

/**
 * Computes R multiple for a single trade: profit or loss / amount risked.
 * Returns null when amountRisked is missing or <= 0 (never Infinity/NaN).
 */
export function computeTradeRMultiple(
  pnl: number | null,
  amountRisked: number | null
): number | null {
  if (pnl === null || amountRisked === null || amountRisked <= 0) {
    return null;
  }
  return Number((pnl / amountRisked).toFixed(4));
}

/**
 * Computes all Section 7 metrics from a set of trades.
 * - Break-even trades (pnl === 0) count as neither wins nor losses.
 * - Division by zero returns null (empty value), never NaN or Infinity.
 */
export function calculateMetrics(
  trades: Trade[],
  accountSize = 25000
): MetricsSummary {
  const active = trades.filter((t) => t.deletedAt === null);
  const closed = active.filter((t) => t.pnl !== null);

  const winsList = closed.filter((t) => (t.pnl ?? 0) > 0);
  const lossesList = closed.filter((t) => (t.pnl ?? 0) < 0);
  const breakEvenList = closed.filter((t) => (t.pnl ?? 0) === 0);

  const totalTrades = active.length;
  const closedTrades = closed.length;
  const wins = winsList.length;
  const losses = lossesList.length;
  const breakEven = breakEvenList.length;

  // PRD: Win rate = winning trades / total trades
  // Using closedTrades for trade outcomes; if closedTrades === 0, returns null.
  const winRate = closedTrades > 0 ? wins / closedTrades : null;
  const lossRate = closedTrades > 0 ? losses / closedTrades : null;

  const totalProfit = winsList.reduce((sum, t) => sum + (t.pnl ?? 0), 0);
  const totalLoss = lossesList.reduce((sum, t) => sum + Math.abs(t.pnl ?? 0), 0);
  const totalPnl = closed.reduce((sum, t) => sum + (t.pnl ?? 0), 0);

  // Profit factor = total profit / total loss (positive number); null if totalLoss === 0
  const profitFactor = totalLoss > 0 ? totalProfit / totalLoss : null;

  const rValues = closed
    .map((t) => t.rMultiple)
    .filter((r): r is number => r !== null && Number.isFinite(r));

  const averageR =
    rValues.length > 0
      ? rValues.reduce((sum, r) => sum + r, 0) / rValues.length
      : null;

  const winRValues = winsList
    .map((t) => t.rMultiple)
    .filter((r): r is number => r !== null && Number.isFinite(r));
  const lossRValues = lossesList
    .map((t) => t.rMultiple)
    .filter((r): r is number => r !== null && Number.isFinite(r));

  const avgWinningR =
    winRValues.length > 0
      ? winRValues.reduce((s, r) => s + r, 0) / winRValues.length
      : 0;
  const avgLosingR =
    lossRValues.length > 0
      ? Math.abs(
          lossRValues.reduce((s, r) => s + r, 0) / lossRValues.length
        )
      : 0;

  // Expectancy (R) = (win rate * average winning R) - (loss rate * average losing R)
  const expectancyR =
    winRate !== null && lossRate !== null && rValues.length > 0
      ? winRate * avgWinningR - lossRate * avgLosingR
      : null;

  // Max drawdown: largest drop from an equity-curve peak to the next low
  const ordered = [...closed].sort((a, b) =>
    (a.closeTime ?? a.openTime).localeCompare(b.closeTime ?? b.openTime)
  );
  let cumulative = 0;
  let peak = 0;
  let maxDrawdownMoney = 0;
  for (const t of ordered) {
    cumulative += t.pnl ?? 0;
    if (cumulative > peak) {
      peak = cumulative;
    }
    const drop = peak - cumulative;
    if (drop > maxDrawdownMoney) {
      maxDrawdownMoney = drop;
    }
  }
  const peakEquityBase = accountSize + peak;
  const maxDrawdownPct =
    peakEquityBase > 0 && closedTrades > 0
      ? maxDrawdownMoney / peakEquityBase
      : null;

  // Discipline score = trades with no broken rules / total trades in the period
  const withinRulesCount = active.filter((t) => t.brokeRules.length === 0).length;
  const disciplineScore = totalTrades > 0 ? withinRulesCount / totalTrades : null;

  return {
    totalTrades,
    closedTrades,
    wins,
    losses,
    breakEven,
    winRate,
    totalPnl,
    totalProfit,
    totalLoss,
    profitFactor,
    averageR,
    expectancyR,
    maxDrawdownMoney,
    maxDrawdownPct,
    disciplineScore,
    withinRulesCount,
    smallSample: totalTrades > 0 && totalTrades < 20,
  };
}

/**
 * Builds chronological equity curve series in both currency and R multiples.
 */
export function buildEquityCurve(
  trades: Trade[],
  timezone = "UTC"
): EquityPoint[] {
  const closed = trades
    .filter((t) => t.deletedAt === null && t.pnl !== null)
    .sort((a, b) =>
      (a.closeTime ?? a.openTime).localeCompare(b.closeTime ?? b.openTime)
    );

  let cumulativeMoney = 0;
  let cumulativeR = 0;

  return closed.map((t, index) => {
    const pnl = t.pnl ?? 0;
    const r = t.rMultiple ?? 0;
    cumulativeMoney += pnl;
    cumulativeR += r;
    const ts = t.closeTime ?? t.openTime;
    let label = ts.slice(5, 10);
    try {
      label = new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "2-digit",
        timeZone: timezone,
      }).format(new Date(ts));
    } catch {
      // Fallback to ISO date slice if timezone invalid
    }

    return {
      index,
      tradeId: t.id,
      label,
      timestamp: ts,
      pnl,
      rMultiple: r,
      cumulativeMoney: Number(cumulativeMoney.toFixed(2)),
      cumulativeR: Number(cumulativeR.toFixed(2)),
    };
  });
}

function getWeekdayName(isoUtc: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: timezone,
    }).format(new Date(isoUtc));
  } catch {
    return "Unknown";
  }
}

/**
 * Aggregates trades by symbol, weekday, setup, or emotion.
 */
export function calculateBreakdown(
  trades: Trade[],
  dimension: "symbol" | "weekday" | "setup" | "emotion",
  timezone = "UTC"
): BreakdownRow[] {
  const active = trades.filter((t) => t.deletedAt === null && t.pnl !== null);
  const groups = new Map<string, Trade[]>();

  for (const t of active) {
    let key = "Unspecified";
    if (dimension === "symbol") {
      key = t.symbol;
    } else if (dimension === "weekday") {
      key = getWeekdayName(t.openTime, timezone);
    } else if (dimension === "setup") {
      key = t.setupTag?.trim() || "Untagged";
    } else if (dimension === "emotion") {
      key = t.emotionTag?.trim() || "Untagged";
    }
    const existing = groups.get(key) ?? [];
    existing.push(t);
    groups.set(key, existing);
  }

  const rows: BreakdownRow[] = [];
  for (const [key, list] of groups.entries()) {
    const wins = list.filter((t) => (t.pnl ?? 0) > 0).length;
    const losses = list.filter((t) => (t.pnl ?? 0) < 0).length;
    const totalPnl = list.reduce((s, t) => s + (t.pnl ?? 0), 0);
    const totalR = list.reduce((s, t) => s + (t.rMultiple ?? 0), 0);
    rows.push({
      key,
      label: key,
      trades: list.length,
      wins,
      losses,
      winRate: list.length > 0 ? wins / list.length : null,
      totalPnl: Number(totalPnl.toFixed(2)),
      totalR: Number(totalR.toFixed(2)),
    });
  }

  if (dimension === "weekday") {
    const order = [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ];
    return rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }

  return rows.sort((a, b) => b.totalPnl - a.totalPnl);
}
