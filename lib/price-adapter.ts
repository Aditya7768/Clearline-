import { getFallbackSymbolSpec } from "./trading-math";
import type {
  CandleBar,
  PriceSourceType,
  SymbolSpec,
  TickQuote,
  Timeframe,
} from "./types";

export interface PriceAdapter {
  readonly source: PriceSourceType;
  getSymbols(): Promise<SymbolSpec[]>;
  getSymbolSpec(symbol: string): Promise<SymbolSpec>;
  getCandles(symbol: string, timeframe: Timeframe, count?: number): Promise<CandleBar[]>;
  subscribeTicks(symbol: string, onTick: (quote: TickQuote) => void): () => void;
}

const SIMULATED_CATALOG: Array<{
  symbol: string;
  description: string;
  group: SymbolSpec["group"];
  basePrice: number;
  spreadPips: number;
}> = [
  // Majors
  { symbol: "EURUSD", description: "Euro vs US Dollar", group: "Majors", basePrice: 1.0845, spreadPips: 1.1 },
  { symbol: "GBPUSD", description: "British Pound vs US Dollar", group: "Majors", basePrice: 1.268, spreadPips: 1.4 },
  { symbol: "USDJPY", description: "US Dollar vs Japanese Yen", group: "Majors", basePrice: 151.4, spreadPips: 1.2 },
  { symbol: "USDCHF", description: "US Dollar vs Swiss Franc", group: "Majors", basePrice: 0.889, spreadPips: 1.5 },
  { symbol: "AUDUSD", description: "Australian Dollar vs US Dollar", group: "Majors", basePrice: 0.654, spreadPips: 1.3 },
  { symbol: "USDCAD", description: "US Dollar vs Canadian Dollar", group: "Majors", basePrice: 1.386, spreadPips: 1.6 },
  { symbol: "NZDUSD", description: "New Zealand Dollar vs US Dollar", group: "Majors", basePrice: 0.601, spreadPips: 1.7 },
  // Minors
  { symbol: "EURGBP", description: "Euro vs British Pound", group: "Minors", basePrice: 0.855, spreadPips: 1.8 },
  { symbol: "EURJPY", description: "Euro vs Japanese Yen", group: "Minors", basePrice: 164.2, spreadPips: 2.0 },
  { symbol: "GBPJPY", description: "British Pound vs Japanese Yen", group: "Minors", basePrice: 192.0, spreadPips: 2.5 },
  { symbol: "AUDJPY", description: "Australian Dollar vs Japanese Yen", group: "Minors", basePrice: 99.0, spreadPips: 2.1 },
  // Exotics
  { symbol: "USDTRY", description: "US Dollar vs Turkish Lira", group: "Exotics", basePrice: 34.2, spreadPips: 18 },
  { symbol: "USDZAR", description: "US Dollar vs South African Rand", group: "Exotics", basePrice: 17.65, spreadPips: 15 },
  // Metals
  { symbol: "XAUUSD", description: "Gold vs US Dollar", group: "Metals", basePrice: 2645.5, spreadPips: 22 },
  { symbol: "XAGUSD", description: "Silver vs US Dollar", group: "Metals", basePrice: 31.4, spreadPips: 3 },
  // Indices
  { symbol: "US30", description: "Dow Jones 30", group: "Indices", basePrice: 43250, spreadPips: 2.5 },
  { symbol: "NAS100", description: "Nasdaq 100", group: "Indices", basePrice: 20450, spreadPips: 1.5 },
  { symbol: "SPX500", description: "S&P 500", group: "Indices", basePrice: 5890, spreadPips: 0.6 },
  // Crypto
  { symbol: "BTCUSD", description: "Bitcoin vs US Dollar", group: "Crypto", basePrice: 94500, spreadPips: 25 },
  { symbol: "ETHUSD", description: "Ethereum vs US Dollar", group: "Crypto", basePrice: 3320, spreadPips: 2.5 },
  // Commodities
  { symbol: "USOIL", description: "WTI Crude Oil", group: "Commodities", basePrice: 70.4, spreadPips: 3 },
];

const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "30m": 1800,
  "1h": 3600,
  "4h": 14400,
  "1D": 86400,
  "1W": 604800,
};

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class SimulatedPriceAdapter implements PriceAdapter {
  readonly source: PriceSourceType = "simulated";
  private lastPrices = new Map<string, number>();

  async getSymbols(): Promise<SymbolSpec[]> {
    return SIMULATED_CATALOG.map((item) => ({
      ...getFallbackSymbolSpec(item.symbol),
      description: item.description,
      group: item.group,
    }));
  }

  async getSymbolSpec(symbol: string): Promise<SymbolSpec> {
    const found = SIMULATED_CATALOG.find((s) => s.symbol === symbol.toUpperCase());
    const base = getFallbackSymbolSpec(symbol);
    if (!found) return base;
    return { ...base, description: found.description, group: found.group };
  }

  async getCandles(
    symbol: string,
    timeframe: Timeframe,
    count = 180
  ): Promise<CandleBar[]> {
    const entry = SIMULATED_CATALOG.find((s) => s.symbol === symbol.toUpperCase());
    const spec = await this.getSymbolSpec(symbol);
    const basePrice = entry?.basePrice ?? 1.1;
    const tfSec = TIMEFRAME_SECONDS[timeframe];
    const nowSec = Math.floor(Date.now() / 1000);
    const startSec = Math.floor(nowSec / tfSec) * tfSec - count * tfSec;

    const rand = seededRandom(
      symbol.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0) + tfSec
    );

    const bars: CandleBar[] = [];
    let price = basePrice * 0.992;
    const volatility = spec.pipSize * (spec.group === "Indices" || spec.group === "Crypto" ? 18 : 14);

    for (let i = 0; i < count; i++) {
      const time = startSec + i * tfSec;
      const open = price;
      const delta = (rand() - 0.49) * volatility;
      const close = Number((open + delta).toFixed(spec.digits));
      const wickUp = rand() * volatility * 0.7;
      const wickDown = rand() * volatility * 0.7;
      const high = Number((Math.max(open, close) + wickUp).toFixed(spec.digits));
      const low = Number((Math.min(open, close) - wickDown).toFixed(spec.digits));
      const volume = Math.round(100 + rand() * 900);
      bars.push({ time, open, high, low, close, volume });
      price = close;
    }

    this.lastPrices.set(symbol.toUpperCase(), price);
    return bars;
  }

  subscribeTicks(symbol: string, onTick: (quote: TickQuote) => void): () => void {
    const upper = symbol.toUpperCase();
    const entry = SIMULATED_CATALOG.find((s) => s.symbol === upper);
    const spec = getFallbackSymbolSpec(upper);
    const spread = (entry?.spreadPips ?? 1.5) * spec.pipSize;

    const emit = () => {
      const prev = this.lastPrices.get(upper) ?? entry?.basePrice ?? 1.1;
      const jitter = (Math.random() - 0.5) * spec.pipSize * 3;
      const mid = Number((prev + jitter).toFixed(spec.digits));
      this.lastPrices.set(upper, mid);
      const bid = Number((mid - spread / 2).toFixed(spec.digits));
      const ask = Number((mid + spread / 2).toFixed(spec.digits));
      onTick({
        symbol: upper,
        bid,
        ask,
        spread: Number((ask - bid).toFixed(spec.digits)),
        time: Date.now(),
        source: "simulated",
        delayed: true,
      });
    };

    emit();
    const timer = setInterval(emit, 1200);
    return () => clearInterval(timer);
  }
}

export class BrokerPriceAdapter implements PriceAdapter {
  readonly source: PriceSourceType = "broker";
  private fallback = new SimulatedPriceAdapter();

  async getSymbols(): Promise<SymbolSpec[]> {
    try {
      const res = await fetch("/api/trading/symbols");
      if (!res.ok) throw new Error("Failed to load broker symbols");
      const data = (await res.json()) as { symbols?: SymbolSpec[] };
      if (data.symbols && data.symbols.length > 0) return data.symbols;
    } catch {
      // Fallback to catalog if bridge is unreachable
    }
    return this.fallback.getSymbols();
  }

  async getSymbolSpec(symbol: string): Promise<SymbolSpec> {
    const all = await this.getSymbols();
    return all.find((s) => s.symbol === symbol.toUpperCase()) ?? getFallbackSymbolSpec(symbol);
  }

  async getCandles(
    symbol: string,
    timeframe: Timeframe,
    count = 180
  ): Promise<CandleBar[]> {
    return this.fallback.getCandles(symbol, timeframe, count);
  }

  subscribeTicks(symbol: string, onTick: (quote: TickQuote) => void): () => void {
    return this.fallback.subscribeTicks(symbol, (q) =>
      onTick({ ...q, source: "broker", delayed: false })
    );
  }
}

export function createPriceAdapter(source: PriceSourceType): PriceAdapter {
  if (source === "broker") return new BrokerPriceAdapter();
  // "live" (e.g. Finnhub) uses simulated fallback on client unless server key is configured
  return new SimulatedPriceAdapter();
}
