import { describe, expect, it } from "vitest";
import {
  executeGuardedBrokerOrder,
  isTicketAlreadyRecorded,
  type BrokerOrderBridge,
} from "./broker-execution";
import {
  calculateLotsFromRisk,
  calculateMarginUsed,
  calculatePnl,
  calculateRiskMoney,
  calculateRiskPct,
  checkSlTpHit,
  getFallbackSymbolSpec,
  getFillPrice,
} from "./trading-math";
import type { OrderAuditEntry } from "./types";

describe("trading-math", () => {
  it("calculates PnL and risk for Forex (EURUSD), JPY (USDJPY), Gold (XAUUSD), and Index (US30)", () => {
    const eurusd = getFallbackSymbolSpec("EURUSD");
    expect(calculatePnl("BUY", 1.08, 1.085, 1.0, eurusd)).toBe(500);

    const usdjpy = getFallbackSymbolSpec("USDJPY");
    const jpyPnl = calculatePnl("BUY", 150.0, 151.0, 1.0, usdjpy);
    expect(jpyPnl).toBeCloseTo(662.25, 1);

    const xauusd = getFallbackSymbolSpec("XAUUSD");
    expect(calculatePnl("BUY", 2600.0, 2610.0, 0.5, xauusd)).toBe(500);

    const us30 = getFallbackSymbolSpec("US30");
    expect(calculatePnl("SELL", 43000, 42950, 2.0, us30)).toBe(100);
  });

  it("fills BUY at Ask and SELL at Bid", () => {
    expect(getFillPrice("BUY", 1.084, 1.0842)).toBe(1.0842);
    expect(getFillPrice("SELL", 1.084, 1.0842)).toBe(1.084);
  });

  it("detects SL and TP hits for paper auto-close", () => {
    expect(checkSlTpHit("BUY", 1.079, 1.0792, 1.08, 1.09)).toEqual({
      hit: "SL",
      exitPrice: 1.08,
    });
    expect(checkSlTpHit("BUY", 1.0905, 1.0907, 1.08, 1.09)).toEqual({
      hit: "TP",
      exitPrice: 1.09,
    });
    expect(checkSlTpHit("SELL", 1.085, 1.0852, 1.09, 1.08)).toBeNull();
  });

  it("calculates risk %, lots from risk %, and margin", () => {
    const eurusd = getFallbackSymbolSpec("EURUSD");
    const riskMoney = calculateRiskMoney("BUY", 1.085, 1.08, 0.2, eurusd);
    expect(riskMoney).toBe(100);
    expect(calculateRiskPct(riskMoney, 10000)).toBe(1);

    const lots = calculateLotsFromRisk(10000, 1, 1.085, 1.08, eurusd);
    expect(lots).toBe(0.2);

    const margin = calculateMarginUsed(1.0, 1.085, eurusd, 100);
    expect(margin).toBe(1085);
  });
});

describe("broker-execution safety & deduplication", () => {
  const mockBridge: BrokerOrderBridge = {
    async placeOrder() {
      return { ok: true, ticket: "MT-9991" };
    },
    async modifyPosition() {
      return { ok: true };
    },
    async closePosition() {
      return { ok: true };
    },
  };

  it("blocks orders when Kill Switch is active or daily loss is reached", async () => {
    const auditLog: OrderAuditEntry[] = [];
    const seen = new Set<string>();

    const killRes = await executeGuardedBrokerOrder({
      bridge: mockBridge,
      accountId: "demo-1",
      token: "tok",
      request: {
        idempotencyKey: "k1",
        symbol: "EURUSD",
        actionType: "ORDER_TYPE_BUY",
        volume: 0.1,
      },
      safety: {
        killSwitchActive: true,
        dailyLossReached: false,
        openPositionsCount: 0,
        maxOpenPositions: 5,
        lots: 0.1,
        maxLotsPerOrder: 5,
      },
      seenIdempotencyKeys: seen,
      auditLog,
    });
    expect(killRes.ok).toBe(false);
    expect(killRes.error).toContain("Kill Switch");

    const lossRes = await executeGuardedBrokerOrder({
      bridge: mockBridge,
      accountId: "demo-1",
      token: "tok",
      request: {
        idempotencyKey: "k2",
        symbol: "EURUSD",
        actionType: "ORDER_TYPE_BUY",
        volume: 0.1,
      },
      safety: {
        killSwitchActive: false,
        dailyLossReached: true,
        openPositionsCount: 0,
        maxOpenPositions: 5,
        lots: 0.1,
        maxLotsPerOrder: 5,
      },
      seenIdempotencyKeys: seen,
      auditLog,
    });
    expect(lossRes.ok).toBe(false);
    expect(lossRes.error).toContain("Daily loss limit");
  });

  it("enforces idempotency and deduplicates closed trades by ticket", async () => {
    const auditLog: OrderAuditEntry[] = [];
    const seen = new Set<string>();

    const first = await executeGuardedBrokerOrder({
      bridge: mockBridge,
      accountId: "demo-1",
      token: "tok",
      request: {
        idempotencyKey: "dup-key",
        symbol: "EURUSD",
        actionType: "ORDER_TYPE_BUY",
        volume: 0.1,
      },
      safety: {
        killSwitchActive: false,
        dailyLossReached: false,
        openPositionsCount: 0,
        maxOpenPositions: 5,
        lots: 0.1,
        maxLotsPerOrder: 5,
      },
      seenIdempotencyKeys: seen,
      auditLog,
    });
    expect(first.ok).toBe(true);

    const second = await executeGuardedBrokerOrder({
      bridge: mockBridge,
      accountId: "demo-1",
      token: "tok",
      request: {
        idempotencyKey: "dup-key",
        symbol: "EURUSD",
        actionType: "ORDER_TYPE_BUY",
        volume: 0.1,
      },
      safety: {
        killSwitchActive: false,
        dailyLossReached: false,
        openPositionsCount: 0,
        maxOpenPositions: 5,
        lots: 0.1,
        maxLotsPerOrder: 5,
      },
      seenIdempotencyKeys: seen,
      auditLog,
    });
    expect(second.ok).toBe(false);
    expect(second.duplicate).toBe(true);

    expect(
      isTicketAlreadyRecorded([{ sourceRef: "MT-9991" }], "MT-9991")
    ).toBe(true);
    expect(
      isTicketAlreadyRecorded([{ sourceRef: "MT-9991" }], "MT-9992")
    ).toBe(false);
  });
});
