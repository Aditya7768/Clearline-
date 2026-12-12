import {
  calculateEventSurprise,
  computeCurrencySentimentSnapshot,
  SUPPORTED_CURRENCIES,
} from "../lib/sentiment";
import type {
  DirectionTag,
  HeadlineItem,
  NewsEvent,
  SentimentWindow,
} from "../lib/types";

/**
 * Provider Adapter interfaces (PRD NEWS-4):
 * Calendar and headline providers can be swapped without changing downstream pipeline.
 */
export interface RawProviderHeadline {
  externalId: string;
  provider: string;
  source: string;
  title: string;
  url: string;
  publishedAt: string;
}

export interface RawProviderEvent {
  externalId: string;
  provider: string;
  currency: string;
  impact: "high" | "medium" | "low";
  event: string;
  scheduledAt: string;
  actual: number | null;
  forecast: number | null;
  previous: number | null;
  unit: string;
}

export interface NewsFeedProviderAdapter {
  name: string;
  fetchLatestHeadlines(): Promise<RawProviderHeadline[]>;
}

export interface CalendarProviderAdapter {
  name: string;
  fetchEvents(): Promise<RawProviderEvent[]>;
}

/**
 * Currency & direction keyword dictionaries maintained by Clearline (PRD 6.10 #8).
 */
const CURRENCY_KEYWORDS: Record<string, RegExp[]> = {
  USD: [/\bUSD\b/i, /\bFed\b/, /\bFOMC\b/, /\bUS\b/, /\bDollar\b/i, /\bTreasury\b/i, /\bPowell\b/i],
  EUR: [/\bEUR\b/i, /\bECB\b/, /\bEurozone\b/i, /\bLagarde\b/i, /\bEuro\b/i],
  GBP: [/\bGBP\b/i, /\bBoE\b/, /\bUK\b/, /\bSterling\b/i, /\bPound\b/i],
  JPY: [/\bJPY\b/i, /\bBoJ\b/, /\bYen\b/i, /\bJapan\b/i],
  XAU: [/\bXAU\b/i, /\bGold\b/i, /\bBullion\b/i],
  CHF: [/\bCHF\b/i, /\bSNB\b/, /\bSwiss\b/i],
  AUD: [/\bAUD\b/i, /\bRBA\b/, /\bAustralia\b/i, /\bAussie\b/i],
  CAD: [/\bCAD\b/i, /\bBoC\b/, /\bCanada\b/i, /\bLoonie\b/i],
  NZD: [/\bNZD\b/i, /\bRBNZ\b/, /\bNew Zealand\b/i],
};

const DIRECTION_KEYWORDS: Array<{
  tag: DirectionTag;
  patterns: RegExp[];
}> = [
  { tag: "Hawkish", patterns: [/\bhawkish\b/i, /\brate hikes?\b/i, /\btightening\b/i, /\bsticky inflation\b/i] },
  { tag: "Dovish", patterns: [/\bdovish\b/i, /\brate cuts?\b/i, /\bpatience\b/i, /\beasing\b/i, /\bcautious\b/i] },
  { tag: "Beat", patterns: [/\bbeats?\b/i, /\bstronger than expected\b/i, /\bsurges?\b/i, /\brebounds?\b/i] },
  { tag: "Miss", patterns: [/\bmiss(es)?\b/i, /\bweaker?\b/i, /\bcontracts?\b/i, /\bdisappoints?\b/i] },
  { tag: "Risk-on", patterns: [/\brisk-on\b/i, /\bsession highs?\b/i, /\brally\b/i] },
  { tag: "Risk-off", patterns: [/\brisk-off\b/i, /\bsafe haven\b/i, /\bsoftness\b/i, /\bsell-off\b/i] },
];

export const SOURCE_WEIGHTS: Record<string, number> = {
  Reuters: 1.0,
  Bloomberg: 1.0,
  "Financial Times": 1.0,
  "Nikkei Asia": 0.95,
  "Dow Jones": 0.9,
  MarketWatch: 0.85,
};

export const EVENT_CONFIG: Record<
  string,
  { directionFlag: "higher_better" | "higher_worse"; typicalSurprise: number }
> = {
  "US CPI (m/m)": { directionFlag: "higher_worse", typicalSurprise: 0.1 },
  "Core CPI (m/m)": { directionFlag: "higher_worse", typicalSurprise: 0.1 },
  "Initial Jobless Claims": { directionFlag: "higher_worse", typicalSurprise: 5 },
  "Eurozone Industrial Production (m/m)": { directionFlag: "higher_better", typicalSurprise: 0.3 },
  "UK GDP (m/m)": { directionFlag: "higher_better", typicalSurprise: 0.1 },
};

export function tagCurrenciesFromHeadline(title: string): string[] {
  const matched: string[] = [];
  for (const [currency, patterns] of Object.entries(CURRENCY_KEYWORDS)) {
    if (patterns.some((p) => p.test(title))) {
      matched.push(currency);
    }
  }
  return matched;
}

export function tagDirectionFromHeadline(title: string): {
  directionTag: DirectionTag;
  matchedText?: string;
} {
  for (const entry of DIRECTION_KEYWORDS) {
    for (const pat of entry.patterns) {
      const m = title.match(pat);
      if (m) {
        return { directionTag: entry.tag, matchedText: m[0] };
      }
    }
  }
  return { directionTag: "None" };
}

export async function scoreWithFinbertService(
  headlines: string[],
  scoringServiceUrl = process.env.SCORING_SERVICE_URL ?? "http://localhost:8001"
) {
  const res = await fetch(`${scoringServiceUrl}/score`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ headlines }),
  });
  if (!res.ok) {
    throw new Error(`Scoring service returned HTTP ${res.status}`);
  }
  return (await res.json()) as Array<{
    headline: string;
    positive: number;
    negative: number;
    neutral: number;
    model_name: string;
    model_version: string;
  }>;
}

export function enrichCalendarEvent(raw: RawProviderEvent): NewsEvent {
  const cfg = EVENT_CONFIG[raw.event] ?? {
    directionFlag: "higher_better" as const,
    typicalSurprise: 1,
  };
  const { surprise, outcomeStatus } = calculateEventSurprise({
    actual: raw.actual,
    forecast: raw.forecast,
    typicalSurprise: cfg.typicalSurprise,
    directionFlag: cfg.directionFlag,
  });

  return {
    id: `${raw.provider}:${raw.externalId}`,
    externalId: raw.externalId,
    provider: raw.provider,
    currency: raw.currency,
    impact: raw.impact,
    event: raw.event,
    scheduledAt: raw.scheduledAt,
    actual: raw.actual,
    forecast: raw.forecast,
    previous: raw.previous,
    unit: raw.unit,
    directionFlag: cfg.directionFlag,
    typicalSurprise: cfg.typicalSurprise,
    surprise,
    outcomeStatus,
  };
}

export function computeAllSnapshots(
  headlines: HeadlineItem[],
  computedAtIso = new Date().toISOString()
) {
  const windows: SentimentWindow[] = ["15m", "1h", "4h", "24h"];
  const snapshots = [];
  for (const currency of SUPPORTED_CURRENCIES) {
    for (const window of windows) {
      snapshots.push(
        computeCurrencySentimentSnapshot({
          currency,
          window,
          headlines,
          computedAtIso,
        })
      );
    }
  }
  return snapshots;
}

/**
 * Reconnect delay helper with exponential backoff capped at 60s (PRD 6.3 & 6.9).
 */
export function getReconnectDelayMs(retryCount: number): number {
  return Math.min(60000, 1000 * Math.pow(2, Math.max(0, retryCount)));
}
