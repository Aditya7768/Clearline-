import type { SymbolSpec } from "./types";

/**
 * Default fallback symbol specifications when broker specs are unavailable.
 */
export function getFallbackSymbolSpec(symbol: string): SymbolSpec {
  const upper = symbol.toUpperCase();
  if (upper === "XAUUSD" || upper.includes("XAU")) {
    return {
      symbol: upper,
      description: "Gold vs US Dollar",
      group: "Metals",
      pipSize: 0.01,
      digits: 2,
      contractSize: 100,
      minLot: 0.01,
      maxLot: 100,
      lotStep: 0.01,
      tickValue: 1,
      baseCurrency: "XAU",
      quoteCurrency: "USD",
    };
  }
  if (upper === "XAGUSD" || upper.includes("XAG")) {
    return {
      symbol: upper,
      description: "Silver vs US Dollar",
      group: "Metals",
      pipSize: 0.001,
      digits: 3,
      contractSize: 5000,
      minLot: 0.01,
      maxLot: 100,
      lotStep: 0.01,
      tickValue: 5,
      baseCurrency: "XAG",
      quoteCurrency: "USD",
    };
  }
  if (upper.endsWith("JPY")) {
    return {
      symbol: upper,
      description: `${upper.slice(0, 3)} vs Japanese Yen`,
      group: upper.startsWith("USD") ? "Majors" : "Minors",
      pipSize: 0.01,
      digits: 3,
      contractSize: 100000,
      minLot: 0.01,
      maxLot: 100,
      lotStep: 0.01,
      tickValue: 6.67,
      baseCurrency: upper.slice(0, 3),
      quoteCurrency: "JPY",
    };
  }
  if (
    upper.includes("US30") ||
    upper.includes("NAS100") ||
    upper.includes("SPX500") ||
    upper.includes("GER40") ||
    upper.includes("UK100")
  ) {
    return {
      symbol: upper,
      description: `${upper} Index`,
      group: "Indices",
      pipSize: 1,
      digits: 1,
      contractSize: 1,
      minLot: 0.1,
      maxLot: 100,
      lotStep: 0.1,
      tickValue: 1,
      baseCurrency: upper,
      quoteCurrency: "USD",
    };
  }
  if (upper.includes("BTC") || upper.includes("ETH") || upper.includes("SOL")) {
    return {
      symbol: upper,
      description: `${upper} Crypto`,
      group: "Crypto",
      pipSize: 1,
      digits: 2,
      contractSize: 1,
      minLot: 0.01,
      maxLot: 50,
      lotStep: 0.01,
      tickValue: 1,
      baseCurrency: upper.slice(0, 3),
      quoteCurrency: "USD",
    };
  }

  return {
    symbol: upper,
    description: `${upper.slice(0, 3)} vs ${upper.slice(3, 6) || "USD"}`,
    group: "Majors",
    pipSize: 0.0001,
    digits: 5,
    contractSize: 100000,
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    tickValue: 10,
    baseCurrency: upper.slice(0, 3),
    quoteCurrency: upper.slice(3, 6) || "USD",
  };
}

/**
 * Market fill price: BUY fills at Ask, SELL fills at Bid.
 */
export function getFillPrice(side: "BUY" | "SELL", bid: number, ask: number): number {
  return side === "BUY" ? ask : bid;
}

/**
 * Pip distance between two prices using the symbol's pipSize.
 */
export function calculatePipDistance(
  priceA: number,
  priceB: number,
  spec: SymbolSpec
): number {
  if (spec.pipSize <= 0) return 0;
  return Math.abs(priceA - priceB) / spec.pipSize;
}

/**
 * Value of 1 pip for 1.00 lot.
 * Uses spec.tickValue when available, or derives from contractSize * pipSize.
 */
export function getPipValuePerLot(spec: SymbolSpec, currentPrice?: number): number {
  if (spec.quoteCurrency === "USD") {
    return spec.contractSize * spec.pipSize;
  }
  if (spec.quoteCurrency === "JPY" && currentPrice && currentPrice > 0) {
    return (spec.contractSize * spec.pipSize) / currentPrice;
  }
  return spec.tickValue > 0 ? spec.tickValue : spec.contractSize * spec.pipSize;
}

/**
 * Profit or loss in account currency (USD) for a position.
 */
export function calculatePnl(
  side: "BUY" | "SELL",
  entryPrice: number,
  exitPrice: number,
  lots: number,
  spec: SymbolSpec
): number {
  const direction = side === "BUY" ? 1 : -1;
  const priceDiff = (exitPrice - entryPrice) * direction;
  const pips = priceDiff / spec.pipSize;
  const pipVal = getPipValuePerLot(spec, exitPrice);
  return Number((pips * pipVal * lots).toFixed(2));
}

/**
 * Money at risk if stop loss is hit.
 */
export function calculateRiskMoney(
  side: "BUY" | "SELL",
  entryPrice: number,
  stopLoss: number | null,
  lots: number,
  spec: SymbolSpec
): number {
  if (stopLoss === null || stopLoss <= 0 || lots <= 0) return 0;
  const pnlAtSl = calculatePnl(side, entryPrice, stopLoss, lots, spec);
  // Risk is positive when SL is a loss; if SL is in profit, risk is 0
  return pnlAtSl < 0 ? Math.abs(pnlAtSl) : 0;
}

/**
 * Risk as a percentage of account balance.
 */
export function calculateRiskPct(riskMoney: number, accountBalance: number): number {
  if (accountBalance <= 0 || riskMoney <= 0) return 0;
  return Number(((riskMoney / accountBalance) * 100).toFixed(2));
}

/**
 * Clamp lots to [minLot, maxLot] and round to nearest lotStep.
 */
export function clampLots(lots: number, spec: SymbolSpec): number {
  if (!Number.isFinite(lots) || lots <= 0) return spec.minLot;
  const stepped = Math.round(lots / spec.lotStep) * spec.lotStep;
  const clamped = Math.min(spec.maxLot, Math.max(spec.minLot, stepped));
  return Number(clamped.toFixed(2));
}

/**
 * Calculate lot size from desired risk % of account balance.
 */
export function calculateLotsFromRisk(
  accountBalance: number,
  riskPct: number,
  entryPrice: number,
  stopLoss: number,
  spec: SymbolSpec
): number {
  if (accountBalance <= 0 || riskPct <= 0 || stopLoss <= 0) return spec.minLot;
  const pips = calculatePipDistance(entryPrice, stopLoss, spec);
  if (pips <= 0) return spec.minLot;
  const targetRiskMoney = (accountBalance * riskPct) / 100;
  const pipVal = getPipValuePerLot(spec, entryPrice);
  if (pipVal <= 0) return spec.minLot;
  const rawLots = targetRiskMoney / (pips * pipVal);
  return clampLots(rawLots, spec);
}

/**
 * Approximate margin required for a position.
 */
export function calculateMarginUsed(
  lots: number,
  entryPrice: number,
  spec: SymbolSpec,
  leverage = 100
): number {
  if (lots <= 0 || entryPrice <= 0 || leverage <= 0) return 0;
  const notional = lots * spec.contractSize * (spec.baseCurrency === "USD" ? 1 : entryPrice);
  return Number((notional / leverage).toFixed(2));
}

/**
 * Check if a paper position's SL or TP is hit by the current Bid/Ask.
 * BUY closes at Bid; SELL closes at Ask.
 */
export function checkSlTpHit(
  side: "BUY" | "SELL",
  bid: number,
  ask: number,
  stopLoss: number | null,
  takeProfit: number | null
): { hit: "SL" | "TP"; exitPrice: number } | null {
  const closePrice = side === "BUY" ? bid : ask;
  if (side === "BUY") {
    if (stopLoss !== null && closePrice <= stopLoss) {
      return { hit: "SL", exitPrice: stopLoss };
    }
    if (takeProfit !== null && closePrice >= takeProfit) {
      return { hit: "TP", exitPrice: takeProfit };
    }
  } else {
    if (stopLoss !== null && closePrice >= stopLoss) {
      return { hit: "SL", exitPrice: stopLoss };
    }
    if (takeProfit !== null && closePrice <= takeProfit) {
      return { hit: "TP", exitPrice: takeProfit };
    }
  }
  return null;
}
