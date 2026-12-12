export type TradeDirection = "Buy" | "Sell";

export type TradingMode = "paper" | "broker";

export type PriceSourceType = "broker" | "live" | "simulated";

export type Timeframe = "1m" | "5m" | "15m" | "30m" | "1h" | "4h" | "1D" | "1W";

export type SymbolGroup =
  | "Majors"
  | "Minors"
  | "Exotics"
  | "Metals"
  | "Indices"
  | "Crypto"
  | "Commodities"
  | "Other";

export interface SymbolSpec {
  symbol: string;
  description: string;
  group: SymbolGroup;
  pipSize: number;
  digits: number;
  contractSize: number;
  minLot: number;
  maxLot: number;
  lotStep: number;
  tickValue: number;
  baseCurrency: string;
  quoteCurrency: string;
}

export interface CandleBar {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface TickQuote {
  symbol: string;
  bid: number;
  ask: number;
  spread: number;
  time: number; // Unix ms
  source: PriceSourceType;
  delayed?: boolean;
}

export interface TradingPosition {
  id: string;
  mode: TradingMode;
  ticket: string;
  symbol: string;
  side: "BUY" | "SELL";
  lots: number;
  entryPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  marginUsed: number;
  riskMoney: number;
  riskPct: number;
  openedAt: string;
  status: "open" | "closed";
  closedAt?: string | null;
  exitPrice?: number | null;
  realizedPnl?: number | null;
}

export type PendingOrderType = "BUY_LIMIT" | "SELL_LIMIT" | "BUY_STOP" | "SELL_STOP";

export interface PendingOrder {
  id: string;
  mode: TradingMode;
  ticket: string;
  symbol: string;
  orderType: PendingOrderType;
  lots: number;
  triggerPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  expiresAt: string | null;
  status: "pending" | "filled" | "cancelled" | "expired";
  createdAt: string;
}

export interface OrderAuditEntry {
  id: string;
  mode: TradingMode;
  idempotencyKey: string;
  action: string;
  symbol: string;
  requestPayload: Record<string, unknown>;
  responsePayload?: Record<string, unknown> | null;
  errorMessage?: string | null;
  createdAt: string;
}

export interface TradingConsoleSettings {
  mode: TradingMode;
  killSwitchActive: boolean;
  brokerRiskAcknowledged: boolean;
  brokerLiveConfirmed: boolean;
  maxOpenPositions: number;
  maxLotsPerOrder: number;
  favouriteSymbols: string[];
}

export type EntryMethod =
  | "manual"
  | "quick"
  | "csv"
  | "statement"
  | "broker"
  | "screenshot"
  | "console_paper"
  | "console_broker";

export type RuleCode =
  | "max_risk"
  | "max_daily_loss"
  | "max_trades"
  | "outside_session"
  | "no_stop_loss"
  | "cooldown"
  | "near_news";

export type NewsMode = "avoid" | "ignore";

export interface RuleBreak {
  code: RuleCode;
  label: string;
  explanation: string;
}

export interface ScreenshotItem {
  id: string;
  tradeId: string;
  url: string;
  kind: "before" | "after";
  createdAt: string;
}

export interface Trade {
  id: string;
  userId: string;
  ticket: string | null;
  symbol: string;
  direction: TradeDirection;
  openTime: string; // UTC ISO string
  closeTime: string | null; // UTC ISO string or null if still open
  entry: number;
  exit: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  lots: number;
  fees: number;
  pnl: number | null; // net PnL in account currency
  riskPct: number | null;
  rMultiple: number | null;
  setupTag: string | null;
  emotionTag: string | null;
  followedPlan: boolean | null;
  notes: string;
  brokeRules: RuleBreak[];
  entryMethod: EntryMethod;
  sourceRef: string | null;
  nearNews: boolean;
  newsMode: NewsMode;
  deletedAt: string | null;
  screenshots?: ScreenshotItem[];
}

export interface RuleVersion {
  id: string;
  userId: string;
  maxRiskPct: number;
  maxRiskEnabled: boolean;
  maxDailyLossPct: number;
  maxDailyLossEnabled: boolean;
  maxTradesDay: number;
  maxTradesEnabled: boolean;
  sessionStart: string; // HH:mm in user's timezone
  sessionEnd: string; // HH:mm in user's timezone
  allowedSessionsEnabled: boolean;
  requireStop: boolean;
  cooldownMin: number;
  cooldownEnabled: boolean;
  newsMode: NewsMode;
  newsBufferBeforeMin: number;
  newsBufferAfterMin: number;
  newsImpactFilter: "high" | "medium";
  newsCurrencyFilter: string[];
  activeFrom: string; // UTC ISO string
}

export interface Profile {
  id: string;
  email: string;
  name: string;
  currency: "USD" | "EUR" | "GBP";
  accountSize: number;
  timezone: string;
  onboardingCompleted: boolean;
  alertLeadMinutes: number;
}

export interface TagItem {
  id: string;
  userId: string;
  kind: "setup" | "emotion";
  name: string;
}

export interface ImportLog {
  id: string;
  userId: string;
  source: string;
  rowCount: number;
  skippedCount: number;
  problemCount: number;
  createdAt: string;
}

export interface BrokerConnection {
  id: string;
  userId: string;
  platform: "MT4" | "MT5" | "cTrader";
  accountLogin: string;
  status: "connected" | "syncing" | "reconnecting" | "disconnected" | "error";
  lastSyncAt: string | null;
  retryCount: number;
  nextRetryAt: string | null;
  errorMessage?: string;
}

export type NewsImpact = "high" | "medium" | "low";
export type EventDirectionFlag = "higher_better" | "higher_worse";

export interface NewsEvent {
  id: string;
  externalId: string;
  provider: string;
  currency: string;
  impact: NewsImpact;
  event: string;
  scheduledAt: string; // UTC ISO
  actual: number | null;
  forecast: number | null;
  previous: number | null;
  unit: string;
  directionFlag: EventDirectionFlag;
  typicalSurprise: number;
  surprise: number | null;
  outcomeStatus: "upcoming" | "better" | "worse" | "inline";
}

export type DirectionTag =
  | "Hawkish"
  | "Dovish"
  | "Beat"
  | "Miss"
  | "Risk-on"
  | "Risk-off"
  | "None";

export interface HeadlineItem {
  id: string;
  externalId: string;
  provider: string;
  source: string;
  title: string;
  url: string;
  publishedAt: string; // UTC ISO
  currencies: string[];
  directionTag: DirectionTag;
  tagSource: "keyword" | "model";
  matchedText?: string;
  probabilities: {
    positive: number;
    negative: number;
    neutral: number;
  };
  modelName: string;
  modelVersion: string;
  sourceWeight: number;
}

export type SentimentWindow = "15m" | "1h" | "4h" | "24h";

export interface SentimentContribution {
  headlineId?: string;
  eventId?: string;
  title: string;
  source: string;
  publishedAt: string;
  directionTag: DirectionTag;
  tagSign: number; // +1, -1, or 0
  intensity: number;
  value: number;
  ageMin: number;
  halfLifeMin: number;
  decay: number;
  sourceWeight: number;
  k: number;
  weight: number;
  contribution: number;
  probabilities: {
    positive: number;
    negative: number;
    neutral: number;
  };
}

export interface SentimentSnapshot {
  id: string;
  currency: string;
  window: SentimentWindow;
  score: number;
  headlineCount: number;
  formulaVersion: string;
  modelVersion: string;
  halfLifeMin: number;
  computedAt: string;
  contributions: SentimentContribution[];
  history24h: { time: string; score: number }[];
}

export type DateRangePreset = "today" | "7d" | "30d" | "all" | "custom";
