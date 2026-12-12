import { describe, expect, it } from "vitest";
import {
  computeDailyStatus,
  evaluateAllTradesInOrder,
  evaluateTradeRules,
  validateRuleDraft,
} from "./rules";
import type { NewsEvent, RuleVersion, Trade } from "./types";

const baseRules: RuleVersion = {
  id: "rule-v2",
  userId: "u-1",
  maxRiskPct: 1.0,
  maxRiskEnabled: true,
  maxDailyLossPct: 3.0,
  maxDailyLossEnabled: true,
  maxTradesDay: 3,
  maxTradesEnabled: true,
  sessionStart: "08:00",
  sessionEnd: "12:00",
  allowedSessionsEnabled: true,
  requireStop: true,
  cooldownMin: 15,
  cooldownEnabled: true,
  newsMode: "ignore",
  newsBufferBeforeMin: 30,
  newsBufferAfterMin: 30,
  newsImpactFilter: "high",
  newsCurrencyFilter: ["USD", "EUR", "GBP", "XAU"],
  activeFrom: "2026-12-01T00:00:00.000Z",
};

function makeTrade(overrides: Partial<Trade>): Trade {
  return {
    id: "t-1",
    userId: "u-1",
    ticket: null,
    symbol: "EURUSD",
    direction: "Buy",
    openTime: "2026-12-05T09:00:00.000Z",
    closeTime: "2026-12-05T09:20:00.000Z",
    entry: 1.055,
    exit: 1.057,
    stopLoss: 1.053,
    takeProfit: 1.059,
    lots: 1.0,
    fees: 0,
    pnl: 200,
    riskPct: 0.8,
    rMultiple: 1.0,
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

describe("lib/rules", () => {
  it("flags each of the 6 core rules + news mode avoid", () => {
    const earlierLoss = makeTrade({
      id: "t-loss",
      openTime: "2026-12-05T08:30:00.000Z",
      closeTime: "2026-12-05T08:50:00.000Z",
      pnl: -500, // -2.0% of $25,000
      riskPct: 0.9,
    });
    const earlier2 = makeTrade({
      id: "t-2",
      openTime: "2026-12-05T09:15:00.000Z",
      closeTime: "2026-12-05T09:25:00.000Z",
      pnl: -200, // cumulative -700 = -2.8%
    });
    const earlier3 = makeTrade({
      id: "t-3",
      openTime: "2026-12-05T09:40:00.000Z",
      closeTime: "2026-12-05T09:50:00.000Z",
      pnl: -100, // cumulative -800 = -3.2% (>= 3.0% daily loss)
    });

    const newsEvents: NewsEvent[] = [
      {
        id: "ev-1",
        externalId: "ext-1",
        provider: "TestProvider",
        currency: "USD",
        impact: "high",
        event: "US CPI (m/m)",
        scheduledAt: "2026-12-05T13:30:00.000Z",
        actual: null,
        forecast: 0.3,
        previous: 0.2,
        unit: "%",
        directionFlag: "higher_worse",
        typicalSurprise: 0.1,
        surprise: null,
        outcomeStatus: "upcoming",
      },
    ];

    // Trade 4 breaks: no stop loss, max risk (1.5%), max daily loss, max trades (4th), outside session (13:20), near news (Avoid)
    const tradeBreaking = makeTrade({
      id: "t-break",
      openTime: "2026-12-05T13:20:00.000Z",
      closeTime: "2026-12-05T13:40:00.000Z",
      stopLoss: null,
      riskPct: 1.5,
      pnl: -250,
    });

    const res = evaluateTradeRules({
      trade: tradeBreaking,
      earlierTradesSameDay: [earlierLoss, earlier2, earlier3],
      rules: { ...baseRules, newsMode: "avoid" },
      accountSize: 25000,
      timezone: "UTC",
      newsEvents,
    });

    const codes = res.brokeRules.map((b) => b.code);
    expect(codes).toContain("no_stop_loss");
    expect(codes).toContain("max_risk");
    expect(codes).toContain("max_daily_loss");
    expect(codes).toContain("max_trades");
    expect(codes).toContain("outside_session");
    expect(codes).toContain("near_news");
    expect(res.nearNews).toBe(true);

    // Cool-down rule: open 5 min after earlierLoss closed at 08:50
    const cooldownTrade = makeTrade({
      id: "t-cd",
      openTime: "2026-12-05T08:55:00.000Z",
      closeTime: "2026-12-05T09:05:00.000Z",
    });
    const cdRes = evaluateTradeRules({
      trade: cooldownTrade,
      earlierTradesSameDay: [earlierLoss],
      rules: baseRules,
      accountSize: 25000,
      timezone: "UTC",
    });
    expect(cdRes.brokeRules.map((b) => b.code)).toContain("cooldown");
  });

  it("evaluates trades against the rule version active when they opened (RUL-5)", () => {
    const oldRules: RuleVersion = {
      ...baseRules,
      id: "rule-v1",
      maxRiskPct: 2.0,
      activeFrom: "2026-11-01T00:00:00.000Z",
    };
    const newRules: RuleVersion = {
      ...baseRules,
      id: "rule-v2",
      maxRiskPct: 1.0,
      activeFrom: "2026-12-01T00:00:00.000Z",
    };

    const oldTrade = makeTrade({
      id: "old",
      openTime: "2026-11-15T09:00:00.000Z",
      closeTime: "2026-11-15T09:30:00.000Z",
      riskPct: 1.5, // allowed under v1 (2.0%)
    });
    const newTrade = makeTrade({
      id: "new",
      openTime: "2026-12-05T09:00:00.000Z",
      closeTime: "2026-12-05T09:30:00.000Z",
      riskPct: 1.5, // breaks v2 (1.0%)
    });

    const evaluated = evaluateAllTradesInOrder({
      trades: [newTrade, oldTrade],
      ruleVersions: [oldRules, newRules],
      accountSize: 25000,
      timezone: "UTC",
    });

    const evalOld = evaluated.find((t) => t.id === "old")!;
    const evalNew = evaluated.find((t) => t.id === "new")!;
    expect(evalOld.brokeRules).toHaveLength(0);
    expect(evalNew.brokeRules.map((b) => b.code)).toContain("max_risk");
  });

  it("computes daily status: clear, news_window, and stop", () => {
    const events: NewsEvent[] = [
      {
        id: "ev-1",
        externalId: "ext-1",
        provider: "TestProvider",
        currency: "USD",
        impact: "high",
        event: "US CPI",
        scheduledAt: "2026-12-05T13:30:00.000Z",
        actual: null,
        forecast: 0.3,
        previous: 0.2,
        unit: "%",
        directionFlag: "higher_worse",
        typicalSurprise: 0.1,
        surprise: null,
        outcomeStatus: "upcoming",
      },
    ];

    const clear = computeDailyStatus({
      trades: [],
      rules: baseRules,
      accountSize: 25000,
      timezone: "UTC",
      nowIso: "2026-12-05T09:00:00.000Z",
      newsEvents: events,
    });
    expect(clear.status).toBe("clear");

    const newsWin = computeDailyStatus({
      trades: [],
      rules: { ...baseRules, newsMode: "avoid" },
      accountSize: 25000,
      timezone: "UTC",
      nowIso: "2026-12-05T13:15:00.000Z",
      newsEvents: events,
    });
    expect(newsWin.status).toBe("news_window");
    expect(newsWin.reason).toContain("14:00");

    const stopped = computeDailyStatus({
      trades: [
        makeTrade({
          id: "t1",
          openTime: "2026-12-05T08:00:00.000Z",
          pnl: -750, // 3% of 25000
        }),
      ],
      rules: baseRules,
      accountSize: 25000,
      timezone: "UTC",
      nowIso: "2026-12-05T10:00:00.000Z",
    });
    expect(stopped.status).toBe("stop");
    expect(stopped.triggeringRule).toBe("Max daily loss");
  });

  it("validates rule input bounds (RUL-3)", () => {
    const errors = validateRuleDraft({
      ...baseRules,
      maxRiskPct: -1,
      maxTradesDay: 2.5,
      cooldownMin: 999,
    });
    expect(errors.maxRiskPct).toBeDefined();
    expect(errors.maxTradesDay).toBeDefined();
    expect(errors.cooldownMin).toBeDefined();
  });
});
