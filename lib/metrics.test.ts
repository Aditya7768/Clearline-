import { describe, expect, it } from "vitest";
import {
  buildEquityCurve,
  calculateBreakdown,
  calculateMetrics,
  computeTradeRMultiple,
} from "./metrics";
import type { Trade } from "./types";

function makeTrade(overrides: Partial<Trade>): Trade {
  return {
    id: "t-1",
    userId: "u-1",
    ticket: null,
    symbol: "XAUUSD",
    direction: "Buy",
    openTime: "2026-12-01T09:00:00.000Z",
    closeTime: "2026-12-01T10:00:00.000Z",
    entry: 2640,
    exit: 2650,
    stopLoss: 2635,
    takeProfit: 2655,
    lots: 0.5,
    fees: 0,
    pnl: 250,
    riskPct: 1,
    rMultiple: 1,
    setupTag: "London breakout",
    emotionTag: "Calm",
    followedPlan: true,
    notes: "",
    brokeRules: [],
    entryMethod: "manual",
    sourceRef: null,
    nearNews: false,
    newsMode: "ignore",
    deletedAt: null,
    ...overrides,
  };
}

describe("lib/metrics", () => {
  it("computes R multiple and handles division by zero safely", () => {
    expect(computeTradeRMultiple(500, 250)).toBe(2);
    expect(computeTradeRMultiple(-250, 250)).toBe(-1);
    expect(computeTradeRMultiple(500, 0)).toBeNull();
    expect(computeTradeRMultiple(500, null)).toBeNull();
    expect(computeTradeRMultiple(null, 250)).toBeNull();
  });

  it("handles empty trade list without errors or Infinity", () => {
    const res = calculateMetrics([], 25000);
    expect(res.totalTrades).toBe(0);
    expect(res.winRate).toBeNull();
    expect(res.profitFactor).toBeNull();
    expect(res.averageR).toBeNull();
    expect(res.expectancyR).toBeNull();
    expect(res.disciplineScore).toBeNull();
    expect(res.maxDrawdownMoney).toBe(0);
  });

  it("counts break-even trades as neither wins nor losses and computes all formulas accurately", () => {
    const trades: Trade[] = [
      makeTrade({
        id: "t-1",
        openTime: "2026-12-01T08:00:00Z",
        closeTime: "2026-12-01T09:00:00Z",
        pnl: 500,
        rMultiple: 2.0,
        brokeRules: [],
      }),
      makeTrade({
        id: "t-2",
        openTime: "2026-12-02T08:00:00Z",
        closeTime: "2026-12-02T09:00:00Z",
        pnl: -250,
        rMultiple: -1.0,
        brokeRules: [
          { code: "max_risk", label: "Max risk", explanation: "Too much risk" },
        ],
      }),
      makeTrade({
        id: "t-3",
        openTime: "2026-12-03T08:00:00Z",
        closeTime: "2026-12-03T09:00:00Z",
        pnl: 0, // break-even
        rMultiple: 0,
        brokeRules: [],
      }),
      makeTrade({
        id: "t-4",
        openTime: "2026-12-04T08:00:00Z",
        closeTime: "2026-12-04T09:00:00Z",
        pnl: 250,
        rMultiple: 1.0,
        brokeRules: [],
      }),
    ];

    const res = calculateMetrics(trades, 25000);
    expect(res.wins).toBe(2);
    expect(res.losses).toBe(1);
    expect(res.breakEven).toBe(1);
    expect(res.winRate).toBeCloseTo(0.5, 4); // 2 wins / 4 total closed trades
    expect(res.totalPnl).toBe(500);
    expect(res.profitFactor).toBeCloseTo(750 / 250, 4); // 3.0
    expect(res.averageR).toBeCloseTo(0.5, 4); // (2 - 1 + 0 + 1) / 4
    // Expectancy = (0.5 * 1.5) - (0.25 * 1.0) = 0.75 - 0.25 = 0.50R
    expect(res.expectancyR).toBeCloseTo(0.5, 4);
    expect(res.maxDrawdownMoney).toBe(250);
    expect(res.disciplineScore).toBeCloseTo(0.75, 4); // 3 of 4 within rules
    expect(res.smallSample).toBe(true);
  });

  it("returns null profitFactor when there are only winning trades (no losses)", () => {
    const trades = [makeTrade({ pnl: 300, rMultiple: 1.2 })];
    const res = calculateMetrics(trades, 25000);
    expect(res.profitFactor).toBeNull();
  });

  it("ignores soft-deleted trades and builds cumulative equity curve", () => {
    const trades = [
      makeTrade({
        id: "a",
        closeTime: "2026-12-01T10:00:00Z",
        pnl: 200,
        rMultiple: 1,
      }),
      makeTrade({
        id: "b",
        closeTime: "2026-12-02T10:00:00Z",
        pnl: -100,
        rMultiple: -0.5,
      }),
      makeTrade({
        id: "c",
        closeTime: "2026-12-03T10:00:00Z",
        pnl: 9999,
        rMultiple: 40,
        deletedAt: "2026-12-04T00:00:00Z",
      }),
    ];

    const curve = buildEquityCurve(trades, "UTC");
    expect(curve).toHaveLength(2);
    expect(curve[0].cumulativeMoney).toBe(200);
    expect(curve[1].cumulativeMoney).toBe(100);
    expect(curve[1].cumulativeR).toBe(0.5);

    const bySymbol = calculateBreakdown(trades, "symbol", "UTC");
    expect(bySymbol).toHaveLength(1);
    expect(bySymbol[0].totalPnl).toBe(100);
  });
});
