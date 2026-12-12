import { evaluateAllTradesInOrder } from "@/lib/rules";
import { calculateEventSurprise } from "@/lib/sentiment";
import type {
  BrokerConnection,
  HeadlineItem,
  ImportLog,
  NewsEvent,
  Profile,
  RuleVersion,
  TagItem,
  Trade,
} from "@/lib/types";

export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";

export const DEFAULT_PROFILE: Profile = {
  id: DEMO_USER_ID,
  email: "marcus@vancecapital.io",
  name: "Marcus Vance",
  currency: "USD",
  accountSize: 25000,
  timezone: "America/Los_Angeles",
  onboardingCompleted: true,
  alertLeadMinutes: 15,
};

export const INITIAL_RULE_VERSIONS: RuleVersion[] = [
  {
    id: "rule-v1",
    userId: DEMO_USER_ID,
    maxRiskPct: 1.5,
    maxRiskEnabled: true,
    maxDailyLossPct: 4.0,
    maxDailyLossEnabled: true,
    maxTradesDay: 4,
    maxTradesEnabled: true,
    sessionStart: "07:00",
    sessionEnd: "15:00",
    allowedSessionsEnabled: true,
    requireStop: true,
    cooldownMin: 10,
    cooldownEnabled: true,
    newsMode: "ignore",
    newsBufferBeforeMin: 30,
    newsBufferAfterMin: 30,
    newsImpactFilter: "high",
    newsCurrencyFilter: ["USD", "EUR", "GBP", "XAU"],
    activeFrom: "2026-10-01T00:00:00.000Z",
  },
  {
    id: "rule-v2",
    userId: DEMO_USER_ID,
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
    activeFrom: "2026-11-15T00:00:00.000Z",
  },
];

export const INITIAL_TAGS: TagItem[] = [
  { id: "tag-s1", userId: DEMO_USER_ID, kind: "setup", name: "London breakout" },
  { id: "tag-s2", userId: DEMO_USER_ID, kind: "setup", name: "Pullback continuation" },
  { id: "tag-s3", userId: DEMO_USER_ID, kind: "setup", name: "Range fade" },
  { id: "tag-s4", userId: DEMO_USER_ID, kind: "setup", name: "Unplanned / Impulse" },
  { id: "tag-e1", userId: DEMO_USER_ID, kind: "emotion", name: "Calm" },
  { id: "tag-e2", userId: DEMO_USER_ID, kind: "emotion", name: "Rushed" },
  { id: "tag-e3", userId: DEMO_USER_ID, kind: "emotion", name: "Revenge" },
  { id: "tag-e4", userId: DEMO_USER_ID, kind: "emotion", name: "Fearful" },
  { id: "tag-e5", userId: DEMO_USER_ID, kind: "emotion", name: "Overconfident" },
];

export const INITIAL_IMPORT_LOGS: ImportLog[] = [
  {
    id: "imp-1",
    userId: DEMO_USER_ID,
    source: "mt5_nov_dec_export.csv",
    rowCount: 94,
    skippedCount: 2,
    problemCount: 0,
    createdAt: "2026-12-08T18:10:00.000Z",
  },
];

export const INITIAL_BROKER_CONNECTIONS: BrokerConnection[] = [
  {
    id: "brk-1",
    userId: DEMO_USER_ID,
    platform: "MT5",
    accountLogin: "50842910",
    status: "disconnected",
    lastSyncAt: null,
    retryCount: 0,
    nextRetryAt: null,
  },
];

/**
 * Generates live economic events relative to referenceNowIso so countdowns and news windows work realistically.
 */
export function buildInitialNewsEvents(referenceNowIso: string): NewsEvent[] {
  const nowMs = new Date(referenceNowIso).getTime();
  const min = 60 * 1000;

  const raw: Array<
    Omit<NewsEvent, "surprise" | "outcomeStatus">
  > = [
    {
      id: "ev-cpi",
      externalId: "cal-us-cpi-1210",
      provider: "Acuity/FXStreet Adapter",
      currency: "USD",
      impact: "high",
      event: "US CPI (m/m)",
      scheduledAt: new Date(nowMs + 72 * min).toISOString(),
      actual: null,
      forecast: 0.3,
      previous: 0.2,
      unit: "%",
      directionFlag: "higher_worse",
      typicalSurprise: 0.1,
    },
    {
      id: "ev-core-cpi",
      externalId: "cal-us-core-cpi-1210",
      provider: "Acuity/FXStreet Adapter",
      currency: "USD",
      impact: "high",
      event: "Core CPI (m/m)",
      scheduledAt: new Date(nowMs + 72 * min).toISOString(),
      actual: null,
      forecast: 0.3,
      previous: 0.3,
      unit: "%",
      directionFlag: "higher_worse",
      typicalSurprise: 0.1,
    },
    {
      id: "ev-claims",
      externalId: "cal-us-claims-1210",
      provider: "Acuity/FXStreet Adapter",
      currency: "USD",
      impact: "high",
      event: "Initial Jobless Claims",
      scheduledAt: new Date(nowMs - 45 * min).toISOString(),
      actual: 214,
      forecast: 220,
      previous: 219,
      unit: "K",
      directionFlag: "higher_worse",
      typicalSurprise: 5,
    },
    {
      id: "ev-eu-ind",
      externalId: "cal-eu-ind-1210",
      provider: "Acuity/FXStreet Adapter",
      currency: "EUR",
      impact: "medium",
      event: "Eurozone Industrial Production (m/m)",
      scheduledAt: new Date(nowMs - 140 * min).toISOString(),
      actual: -0.4,
      forecast: -0.1,
      previous: 0.2,
      unit: "%",
      directionFlag: "higher_better",
      typicalSurprise: 0.3,
    },
    {
      id: "ev-uk-gdp",
      externalId: "cal-uk-gdp-1210",
      provider: "Acuity/FXStreet Adapter",
      currency: "GBP",
      impact: "high",
      event: "UK GDP (m/m)",
      scheduledAt: new Date(nowMs - 210 * min).toISOString(),
      actual: 0.2,
      forecast: 0.1,
      previous: 0.0,
      unit: "%",
      directionFlag: "higher_better",
      typicalSurprise: 0.1,
    },
    {
      id: "ev-jp-tankan",
      externalId: "cal-jp-tankan-1210",
      provider: "Acuity/FXStreet Adapter",
      currency: "JPY",
      impact: "medium",
      event: "BoJ Tankan Large Manufacturers",
      scheduledAt: new Date(nowMs + 310 * min).toISOString(),
      actual: null,
      forecast: 13,
      previous: 12,
      unit: "",
      directionFlag: "higher_better",
      typicalSurprise: 2,
    },
    {
      id: "ev-au-emp",
      externalId: "cal-au-emp-1211",
      provider: "Acuity/FXStreet Adapter",
      currency: "AUD",
      impact: "high",
      event: "Australia Employment Change",
      scheduledAt: new Date(nowMs + 960 * min).toISOString(),
      actual: null,
      forecast: 25.0,
      previous: 15.9,
      unit: "K",
      directionFlag: "higher_better",
      typicalSurprise: 12,
    },
    {
      id: "ev-ca-rate",
      externalId: "cal-ca-boc-1211",
      provider: "Acuity/FXStreet Adapter",
      currency: "CAD",
      impact: "high",
      event: "BoC Policy Rate Decision",
      scheduledAt: new Date(nowMs + 1440 * min).toISOString(),
      actual: null,
      forecast: 3.25,
      previous: 3.5,
      unit: "%",
      directionFlag: "higher_better",
      typicalSurprise: 0.25,
    },
  ];

  return raw.map((ev) => {
    const { surprise, outcomeStatus } = calculateEventSurprise({
      actual: ev.actual,
      forecast: ev.forecast,
      typicalSurprise: ev.typicalSurprise,
      directionFlag: ev.directionFlag,
    });
    return { ...ev, surprise, outcomeStatus };
  });
}

export function buildInitialHeadlines(referenceNowIso: string): HeadlineItem[] {
  const nowMs = new Date(referenceNowIso).getTime();
  const min = 60 * 1000;

  return [
    {
      id: "hl-1",
      externalId: "news-101",
      provider: "Finlight Stream",
      source: "Reuters",
      title: "Fed officials signal more rate hikes may be needed if inflation stays sticky",
      url: "https://www.reuters.com/markets/",
      publishedAt: new Date(nowMs - 10 * min).toISOString(),
      currencies: ["USD"],
      directionTag: "Hawkish",
      tagSource: "keyword",
      matchedText: "rate hikes",
      probabilities: { positive: 0.1, negative: 0.6, neutral: 0.3 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "hl-2",
      externalId: "news-102",
      provider: "Finlight Stream",
      source: "Bloomberg",
      title: "Bullion holds near session highs ahead of US inflation report",
      url: "https://www.bloomberg.com/markets",
      publishedAt: new Date(nowMs - 16 * min).toISOString(),
      currencies: ["XAU"],
      directionTag: "Risk-on",
      tagSource: "keyword",
      matchedText: "session highs",
      probabilities: { positive: 0.72, negative: 0.08, neutral: 0.2 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "hl-3",
      externalId: "news-103",
      provider: "Finlight Stream",
      source: "Bloomberg",
      title: "Weak consumer confidence reading weighs on near-term US growth tone",
      url: "https://www.bloomberg.com/markets",
      publishedAt: new Date(nowMs - 20 * min).toISOString(),
      currencies: ["USD"],
      directionTag: "Miss",
      tagSource: "keyword",
      matchedText: "Weak",
      probabilities: { positive: 0.05, negative: 0.8, neutral: 0.15 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "hl-4",
      externalId: "news-104",
      provider: "Finlight Stream",
      source: "Financial Times",
      title: "US jobs growth beats forecast as initial claims drop to 214K",
      url: "https://www.ft.com/markets",
      publishedAt: new Date(nowMs - 30 * min).toISOString(),
      currencies: ["USD"],
      directionTag: "Beat",
      tagSource: "keyword",
      matchedText: "beats forecast",
      probabilities: { positive: 0.85, negative: 0.05, neutral: 0.1 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "hl-5",
      externalId: "news-105",
      provider: "Finlight Stream",
      source: "Financial Times",
      title: "Eurozone factory output contracts faster than expected in latest print",
      url: "https://www.ft.com/markets",
      publishedAt: new Date(nowMs - 34 * min).toISOString(),
      currencies: ["EUR"],
      directionTag: "Miss",
      tagSource: "keyword",
      matchedText: "contracts",
      probabilities: { positive: 0.06, negative: 0.78, neutral: 0.16 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "hl-6",
      externalId: "news-106",
      provider: "Finlight Stream",
      source: "MarketWatch",
      title: "UK monthly growth beats consensus as services sector rebounds",
      url: "https://www.marketwatch.com/",
      publishedAt: new Date(nowMs - 44 * min).toISOString(),
      currencies: ["GBP"],
      directionTag: "Beat",
      tagSource: "keyword",
      matchedText: "beats consensus",
      probabilities: { positive: 0.76, negative: 0.07, neutral: 0.17 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 0.9,
    },
    {
      id: "hl-7",
      externalId: "news-107",
      provider: "Finlight Stream",
      source: "MarketWatch",
      title: "Oil slump eases headline inflation worries ahead of CPI",
      url: "https://www.marketwatch.com/",
      publishedAt: new Date(nowMs - 55 * min).toISOString(),
      currencies: ["USD", "CAD"],
      directionTag: "None",
      tagSource: "keyword",
      probabilities: { positive: 0.55, negative: 0.15, neutral: 0.3 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 0.8,
    },
    {
      id: "hl-8",
      externalId: "news-108",
      provider: "Finlight Stream",
      source: "Nikkei Asia",
      title: "BoJ policymakers signal patience before adjusting yield settings",
      url: "https://asia.nikkei.com/",
      publishedAt: new Date(nowMs - 40 * min).toISOString(),
      currencies: ["JPY"],
      directionTag: "Dovish",
      tagSource: "keyword",
      matchedText: "patience",
      probabilities: { positive: 0.14, negative: 0.62, neutral: 0.24 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 0.95,
    },
    {
      id: "hl-9",
      externalId: "news-109",
      provider: "Finlight Stream",
      source: "Reuters",
      title: "SNB reserves update shows balanced FX flows through November",
      url: "https://www.reuters.com/markets/",
      publishedAt: new Date(nowMs - 48 * min).toISOString(),
      currencies: ["CHF"],
      directionTag: "None",
      tagSource: "keyword",
      probabilities: { positive: 0.38, negative: 0.3, neutral: 0.32 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "hl-10",
      externalId: "news-110",
      provider: "Finlight Stream",
      source: "Bloomberg",
      title: "Iron ore softness weighs on Australian trade balance expectations",
      url: "https://www.bloomberg.com/markets",
      publishedAt: new Date(nowMs - 50 * min).toISOString(),
      currencies: ["AUD", "NZD"],
      directionTag: "Risk-off",
      tagSource: "keyword",
      matchedText: "softness",
      probabilities: { positive: 0.08, negative: 0.64, neutral: 0.28 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "hl-11",
      externalId: "news-111",
      provider: "Finlight Stream",
      source: "Dow Jones",
      title: "Bank of Canada outlook turns cautious as domestic demand cools",
      url: "https://www.wsj.com/markets",
      publishedAt: new Date(nowMs - 140 * min).toISOString(),
      currencies: ["CAD"],
      directionTag: "Dovish",
      tagSource: "keyword",
      matchedText: "cautious",
      probabilities: { positive: 0.12, negative: 0.68, neutral: 0.2 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 0.9,
    },
    {
      id: "hl-12",
      externalId: "news-112",
      provider: "Finlight Stream",
      source: "Reuters",
      title: "Treasury yields dip slightly as traders wait on inflation release",
      url: "https://www.reuters.com/markets/",
      publishedAt: new Date(nowMs - 200 * min).toISOString(),
      currencies: ["USD", "XAU"],
      directionTag: "None",
      tagSource: "keyword",
      probabilities: { positive: 0.34, negative: 0.33, neutral: 0.33 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
  ];
}

/**
 * Generates ~100 realistic trades over 30 days ending on referenceNowIso (default 2026-12-10)
 * including deliberate rule breaks for all 6 rules + news mode.
 */
export function buildInitialTrades(
  referenceNowIso: string,
  newsEvents: NewsEvent[]
): Trade[] {
  const refDate = new Date(referenceNowIso);
  const trades: Trade[] = [];

  // Helper to create UTC timestamp in America/Los_Angeles trading window (08:00-12:00 PST = 16:00-20:00 UTC)
  const makeDateIso = (daysAgo: number, utcHour: number, utcMin: number) => {
    const d = new Date(
      Date.UTC(
        refDate.getUTCFullYear(),
        refDate.getUTCMonth(),
        refDate.getUTCDate() - daysAgo,
        utcHour,
        utcMin,
        0
      )
    );
    return d.toISOString();
  };

  const symbols = ["XAUUSD", "EURUSD", "NAS100", "GBPUSD", "USDJPY"] as const;
  const setups = [
    "London breakout",
    "Pullback continuation",
    "Range fade",
    "London breakout",
    "Pullback continuation",
  ];

  // Deterministic pseudo-random helper so dataset is repeatable
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let ticketNum = 4720;

  // Build 96 historical trades across daysAgo = 29 down to 1
  for (let daysAgo = 29; daysAgo >= 1; daysAgo--) {
    const baseHourUtc = 16; // 08:00 PST (within 08:00-12:00 PST allowed session)
    const tradesForDay = daysAgo % 5 === 0 ? 4 : daysAgo % 3 === 0 ? 3 : 3;

    for (let slot = 0; slot < tradesForDay; slot++) {
      ticketNum++;
      const sym = symbols[(daysAgo + slot) % symbols.length];
      const dir = (daysAgo + slot) % 2 === 0 ? "Buy" : "Sell";
      const r = nextRand();

      // Deliberate rule breaks sprinkled systematically across the 30 days
      const isMaxRiskBreak = daysAgo === 5 && slot === 1; // breaks max risk (1.40%)
      const isNoStopBreak = daysAgo === 11 && slot === 2; // breaks require stop loss
      const isOutsideSessionBreak = daysAgo === 7 && slot === 2; // 14:40 PST (22:40 UTC)
      const isMaxTradesBreak = daysAgo % 5 === 0 && slot === 3; // 4th trade of day (limit 3)
      const isCooldownBreak = daysAgo === 9 && slot === 1; // 6 min after slot 0 loss
      const isDailyLossDay = daysAgo === 14; // 3 consecutive big losses hitting 3.0% daily loss

      let openHour = baseHourUtc + slot;
      let openMin = 15 + ((slot * 17) % 35);
      if (isOutsideSessionBreak) {
        openHour = 22; // 14:40 PST -> outside 08:00-12:00 PST
        openMin = 40;
      }
      if (isCooldownBreak) {
        // slot 0 opened at 16:15, closed at 16:35 as a loss -> open slot 1 at 16:41 (6 min cooldown)
        openHour = 16;
        openMin = 41;
      }

      const openTime = makeDateIso(daysAgo, openHour, openMin);
      const durationMin = isCooldownBreak ? 18 : 20 + Math.floor(r * 35);
      const closeTime = new Date(
        new Date(openTime).getTime() + durationMin * 60000
      ).toISOString();

      let riskPct = Number((0.75 + r * 0.22).toFixed(2));
      if (isMaxRiskBreak) riskPct = 1.4;
      if (isDailyLossDay) riskPct = 1.05;

      const isWin = isDailyLossDay
        ? false
        : isMaxRiskBreak || isNoStopBreak || isCooldownBreak || isOutsideSessionBreak
        ? false
        : r > 0.37;

      const riskMoney = (25000 * riskPct) / 100;
      const rMultiple = isWin
        ? Number((0.8 + r * 1.6).toFixed(2))
        : isDailyLossDay
        ? -1.05
        : -1.0;
      const pnl = Number((riskMoney * rMultiple).toFixed(2));

      const basePrice =
        sym === "XAUUSD"
          ? 2642.5
          : sym === "EURUSD"
          ? 1.056
          : sym === "GBPUSD"
          ? 1.274
          : sym === "USDJPY"
          ? 151.4
          : 21240;

      const slDelta =
        sym === "XAUUSD"
          ? 5.0
          : sym === "NAS100"
          ? 35
          : sym === "USDJPY"
          ? 0.25
          : 0.0022;

      const entry = basePrice;
      const stopLoss = isNoStopBreak
        ? null
        : Number(
            (dir === "Buy" ? entry - slDelta : entry + slDelta).toFixed(
              sym === "EURUSD" || sym === "GBPUSD" ? 4 : 2
            )
          );
      const exit = Number(
        (
          entry +
          (dir === "Buy" ? 1 : -1) * slDelta * rMultiple
        ).toFixed(sym === "EURUSD" || sym === "GBPUSD" ? 4 : 2)
      );

      const lots =
        sym === "XAUUSD"
          ? isMaxRiskBreak
            ? 0.7
            : 0.45
          : sym === "NAS100"
          ? 0.5
          : 1.0;

      const setupTag =
        isMaxRiskBreak || isCooldownBreak
          ? "Unplanned / Impulse"
          : setups[(daysAgo + slot) % setups.length];

      const emotionTag = isMaxRiskBreak
        ? "Revenge"
        : isCooldownBreak
        ? "Revenge"
        : isOutsideSessionBreak
        ? "Rushed"
        : isNoStopBreak
        ? "Overconfident"
        : isWin
        ? "Calm"
        : r < 0.15
        ? "Fearful"
        : "Calm";

      const notes = isMaxRiskBreak
        ? "Entered right after taking a loss without waiting for my 15-minute cool-down. Sized up to 0.70 lots to try to win it back quickly."
        : isNoStopBreak
        ? "Forgot to place stop loss order on entry."
        : isOutsideSessionBreak
        ? "Chased late afternoon move outside London/NY overlap plan."
        : isWin
        ? "Waited for structure break and retest, managed risk cleanly."
        : "Followed plan; normal stop-out within risk limit.";

      trades.push({
        id: `tr-${ticketNum}`,
        userId: DEMO_USER_ID,
        ticket: String(ticketNum),
        symbol: sym,
        direction: dir,
        openTime,
        closeTime,
        entry,
        exit,
        stopLoss,
        takeProfit:
          stopLoss !== null
            ? Number(
                (entry + (dir === "Buy" ? 1 : -1) * slDelta * 2).toFixed(
                  sym === "EURUSD" || sym === "GBPUSD" ? 4 : 2
                )
              )
            : null,
        lots,
        fees: -4.5,
        pnl,
        riskPct,
        rMultiple,
        setupTag,
        emotionTag,
        followedPlan: !isMaxRiskBreak && !isCooldownBreak && !isNoStopBreak,
        notes,
        brokeRules: [],
        entryMethod: daysAgo % 4 === 0 ? "manual" : "csv",
        sourceRef: daysAgo % 4 === 0 ? null : "mt5_nov_dec_export.csv",
        nearNews: false,
        newsMode: "ignore",
        deletedAt: null,
        screenshots: [],
      });
    }
  }

  // Add today's 2 winning trades (daysAgo = 0) so the dashboard matches "Clear to trade · 2 of 3 trades · +$420.00"
  const todayT1Open = makeDateIso(0, 16, 42); // 08:42 PST
  const todayT1Close = makeDateIso(0, 17, 10);
  trades.push({
    id: "tr-4901",
    userId: DEMO_USER_ID,
    ticket: "4901",
    symbol: "EURUSD",
    direction: "Sell",
    openTime: todayT1Open,
    closeTime: todayT1Close,
    entry: 1.0582,
    exit: 1.0569,
    stopLoss: 1.0604,
    takeProfit: 1.0545,
    lots: 1.2,
    fees: -4.0,
    pnl: 130.0,
    riskPct: 0.95,
    rMultiple: 0.55,
    setupTag: "Pullback continuation",
    emotionTag: "Calm",
    followedPlan: true,
    notes: "Clean rejection at London range high. Took partials at 1:1.",
    brokeRules: [],
    entryMethod: "quick",
    sourceRef: null,
    nearNews: false,
    newsMode: "ignore",
    deletedAt: null,
    screenshots: [],
  });

  const todayT2Open = makeDateIso(0, 18, 18); // 10:18 PST
  const todayT2Close = makeDateIso(0, 18, 49);
  trades.push({
    id: "tr-4902",
    userId: DEMO_USER_ID,
    ticket: "4902",
    symbol: "XAUUSD",
    direction: "Buy",
    openTime: todayT2Open,
    closeTime: todayT2Close,
    entry: 2644.2,
    exit: 2651.45,
    stopLoss: 2639.7,
    takeProfit: 2655.0,
    lots: 0.4,
    fees: -2.8,
    pnl: 290.0,
    riskPct: 0.8,
    rMultiple: 1.45,
    setupTag: "London breakout",
    emotionTag: "Calm",
    followedPlan: true,
    notes: "Gold broke above Asian high with steady volume; trailed stop below 5m swing.",
    brokeRules: [],
    entryMethod: "manual",
    sourceRef: null,
    nearNews: false,
    newsMode: "ignore",
    deletedAt: null,
    screenshots: [],
  });

  return evaluateAllTradesInOrder({
    trades,
    ruleVersions: INITIAL_RULE_VERSIONS,
    accountSize: DEFAULT_PROFILE.accountSize,
    timezone: DEFAULT_PROFILE.timezone,
    currencySymbol: "$",
    newsEvents,
  });
}
