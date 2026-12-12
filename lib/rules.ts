import type {
  NewsEvent,
  RuleBreak,
  RuleVersion,
  Trade,
} from "./types";

export interface DailyStatusResult {
  status: "clear" | "news_window" | "stop";
  headline: string;
  reason: string;
  triggeringRule: string | null;
  dailyLossUsedPct: number;
  dailyLossLimitPct: number;
  tradesUsedToday: number;
  maxTradesToday: number;
  lastTradeRiskPct: number | null;
  maxRiskPerTradePct: number;
  activeNewsEvent: NewsEvent | null;
  newsWindowEndsAt: string | null;
}

export interface RuleValidationErrors {
  maxRiskPct?: string;
  maxDailyLossPct?: string;
  maxTradesDay?: string;
  sessionStart?: string;
  sessionEnd?: string;
  cooldownMin?: string;
  newsBufferBeforeMin?: string;
  newsBufferAfterMin?: string;
}

/**
 * Formats a UTC ISO date into YYYY-MM-DD in the given IANA timezone.
 */
export function getLocalDayKey(isoUtc: string, timezone = "UTC"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(isoUtc));
    const y = parts.find((p) => p.type === "year")?.value ?? "1970";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return isoUtc.slice(0, 10);
  }
}

/**
 * Returns minutes since midnight (0..1439) in the given timezone.
 */
export function getLocalMinutesOfDay(isoUtc: string, timezone = "UTC"): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(isoUtc));
    const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return (hh % 24) * 60 + mm;
  } catch {
    const d = new Date(isoUtc);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  }
}

function parseHhMm(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/**
 * Selects the rule version active at the moment a trade opened.
 * Falls back to the earliest rule version if none precedes openTime.
 */
export function getActiveRuleForTime(
  ruleVersions: RuleVersion[],
  openTimeUtc: string
): RuleVersion {
  if (ruleVersions.length === 0) {
    throw new Error("At least one RuleVersion is required");
  }
  const sorted = [...ruleVersions].sort((a, b) =>
    a.activeFrom.localeCompare(b.activeFrom)
  );
  const openMs = new Date(openTimeUtc).getTime();
  let chosen = sorted[0];
  for (const rv of sorted) {
    if (new Date(rv.activeFrom).getTime() <= openMs) {
      chosen = rv;
    }
  }
  return chosen;
}

/**
 * Checks whether a timestamp falls inside a buffer around any matching news event.
 */
export function findNewsWindowEvent(
  timestampUtc: string,
  events: NewsEvent[],
  rules: RuleVersion
): NewsEvent | null {
  const tsMs = new Date(timestampUtc).getTime();
  const beforeMs = rules.newsBufferBeforeMin * 60 * 1000;
  const afterMs = rules.newsBufferAfterMin * 60 * 1000;

  for (const ev of events) {
    const impactOk =
      rules.newsImpactFilter === "high"
        ? ev.impact === "high"
        : ev.impact === "high" || ev.impact === "medium";
    if (!impactOk) continue;

    if (
      rules.newsCurrencyFilter.length > 0 &&
      !rules.newsCurrencyFilter.includes(ev.currency)
    ) {
      continue;
    }

    const evMs = new Date(ev.scheduledAt).getTime();
    if (tsMs >= evMs - beforeMs && tsMs <= evMs + afterMs) {
      return ev;
    }
  }
  return null;
}

/**
 * Evaluates a single trade against earlier trades on the same day and the active rule version.
 * PRD RUL-6: Evaluation function takes one trade plus the day's earlier trades and the active rules,
 * and returns a list of broken rules.
 */
export function evaluateTradeRules(params: {
  trade: Trade;
  earlierTradesSameDay: Trade[];
  rules: RuleVersion;
  accountSize: number;
  timezone?: string;
  currencySymbol?: string;
  newsEvents?: NewsEvent[];
}): { brokeRules: RuleBreak[]; nearNews: boolean } {
  const {
    trade,
    earlierTradesSameDay,
    rules,
    accountSize,
    timezone = "UTC",
    currencySymbol = "$",
    newsEvents = [],
  } = params;

  const brokeRules: RuleBreak[] = [];

  // 1. Require stop loss
  if (rules.requireStop && (trade.stopLoss === null || trade.stopLoss <= 0)) {
    brokeRules.push({
      code: "no_stop_loss",
      label: "No stop loss",
      explanation: "You opened this trade without a protective stop loss.",
    });
  }

  // 2. Max risk per trade
  if (
    rules.maxRiskEnabled &&
    trade.riskPct !== null &&
    trade.riskPct > rules.maxRiskPct
  ) {
    const riskMoney = (accountSize * trade.riskPct) / 100;
    brokeRules.push({
      code: "max_risk",
      label: "Max risk",
      explanation: `You risked ${trade.riskPct.toFixed(2)}% (${currencySymbol}${riskMoney.toFixed(2)}), which is above your ${rules.maxRiskPct.toFixed(2)}% max risk rule.`,
    });
  }

  // 3. Max daily loss (check cumulative loss of earlier trades + this trade at/before open)
  if (rules.maxDailyLossEnabled && accountSize > 0) {
    const earlierNetPnl = earlierTradesSameDay.reduce(
      (sum, t) => sum + (t.pnl ?? 0),
      0
    );
    const earlierLossPct =
      earlierNetPnl < 0 ? (Math.abs(earlierNetPnl) / accountSize) * 100 : 0;
    const combinedNetPnl = earlierNetPnl + (trade.pnl ?? 0);
    const combinedLossPct =
      combinedNetPnl < 0 ? (Math.abs(combinedNetPnl) / accountSize) * 100 : 0;

    // Trigger if daily loss was already reached before opening, or this trade pushed day into max daily loss
    if (
      earlierLossPct >= rules.maxDailyLossPct ||
      combinedLossPct >= rules.maxDailyLossPct
    ) {
      const triggeredPct = Math.max(earlierLossPct, combinedLossPct);
      brokeRules.push({
        code: "max_daily_loss",
        label: "Max daily loss",
        explanation: `Your day's total loss reached ${triggeredPct.toFixed(2)}%, hitting your ${rules.maxDailyLossPct.toFixed(2)}% daily loss limit.`,
      });
    }
  }

  // 4. Max trades per day
  if (
    rules.maxTradesEnabled &&
    earlierTradesSameDay.length + 1 > rules.maxTradesDay
  ) {
    brokeRules.push({
      code: "max_trades",
      label: "Max trades",
      explanation: `This was trade #${earlierTradesSameDay.length + 1} of the day, above your ${rules.maxTradesDay} trade daily limit.`,
    });
  }

  // 5. Allowed trading sessions
  if (rules.allowedSessionsEnabled) {
    const openMin = getLocalMinutesOfDay(trade.openTime, timezone);
    const startMin = parseHhMm(rules.sessionStart);
    const endMin = parseHhMm(rules.sessionEnd);

    const insideSession =
      startMin <= endMin
        ? openMin >= startMin && openMin <= endMin
        : openMin >= startMin || openMin <= endMin;

    if (!insideSession) {
      brokeRules.push({
        code: "outside_session",
        label: "Outside session",
        explanation: `Opened outside your allowed ${rules.sessionStart}–${rules.sessionEnd} trading window.`,
      });
    }
  }

  // 6. Cool-down after a loss
  if (rules.cooldownEnabled && rules.cooldownMin > 0) {
    const openMs = new Date(trade.openTime).getTime();
    const earlierLosses = earlierTradesSameDay.filter(
      (t) => (t.pnl ?? 0) < 0
    );
    for (const lossTrade of earlierLosses) {
      const refTime = lossTrade.closeTime ?? lossTrade.openTime;
      const diffMin = (openMs - new Date(refTime).getTime()) / (60 * 1000);
      if (diffMin >= 0 && diffMin < rules.cooldownMin) {
        brokeRules.push({
          code: "cooldown",
          label: "Cool-down",
          explanation: `Opened ${Math.round(diffMin)} minutes after a loss, inside your ${rules.cooldownMin}-minute cool-down window.`,
        });
        break;
      }
    }
  }

  // 7. News mode (Avoid vs Ignore)
  const matchingNews = findNewsWindowEvent(trade.openTime, newsEvents, rules);
  const nearNews = matchingNews !== null;
  if (nearNews && rules.newsMode === "avoid" && matchingNews) {
    brokeRules.push({
      code: "near_news",
      label: "Traded near news",
      explanation: `Opened near high-impact news (${matchingNews.currency} ${matchingNews.event}) while News mode was set to Avoid.`,
    });
  }

  return { brokeRules, nearNews };
}

/**
 * Re-evaluates all trades in open-time order using the rule version active when each trade opened.
 */
export function evaluateAllTradesInOrder(params: {
  trades: Trade[];
  ruleVersions: RuleVersion[];
  accountSize: number;
  timezone?: string;
  currencySymbol?: string;
  newsEvents?: NewsEvent[];
}): Trade[] {
  const {
    trades,
    ruleVersions,
    accountSize,
    timezone = "UTC",
    currencySymbol = "$",
    newsEvents = [],
  } = params;

  const activeTrades = trades
    .filter((t) => t.deletedAt === null)
    .sort((a, b) => a.openTime.localeCompare(b.openTime));

  const deletedTrades = trades.filter((t) => t.deletedAt !== null);

  const byDay = new Map<string, Trade[]>();
  const evaluated: Trade[] = [];

  for (const trade of activeTrades) {
    const dayKey = getLocalDayKey(trade.openTime, timezone);
    const earlierSameDay = byDay.get(dayKey) ?? [];
    const activeRules = getActiveRuleForTime(ruleVersions, trade.openTime);

    const { brokeRules, nearNews } = evaluateTradeRules({
      trade,
      earlierTradesSameDay: earlierSameDay,
      rules: activeRules,
      accountSize,
      timezone,
      currencySymbol,
      newsEvents,
    });

    const updated: Trade = {
      ...trade,
      brokeRules,
      nearNews,
      newsMode: activeRules.newsMode,
    };

    earlierSameDay.push(updated);
    byDay.set(dayKey, earlierSameDay);
    evaluated.push(updated);
  }

  return [...evaluated, ...deletedTrades].sort((a, b) =>
    b.openTime.localeCompare(a.openTime)
  );
}

/**
 * PRD RUL-8 & NEWS-2: Returns Clear to trade, News window (amber), or Stop trading for today (red).
 */
export function computeDailyStatus(params: {
  trades: Trade[];
  rules: RuleVersion;
  accountSize: number;
  timezone?: string;
  nowIso?: string;
  newsEvents?: NewsEvent[];
}): DailyStatusResult {
  const {
    trades,
    rules,
    accountSize,
    timezone = "UTC",
    nowIso = new Date().toISOString(),
    newsEvents = [],
  } = params;

  const todayKey = getLocalDayKey(nowIso, timezone);
  const todaysTrades = trades
    .filter(
      (t) =>
        t.deletedAt === null &&
        getLocalDayKey(t.openTime, timezone) === todayKey
    )
    .sort((a, b) => a.openTime.localeCompare(b.openTime));

  const netPnlToday = todaysTrades.reduce((s, t) => s + (t.pnl ?? 0), 0);
  const dailyLossUsedPct =
    accountSize > 0 && netPnlToday < 0
      ? Number(((Math.abs(netPnlToday) / accountSize) * 100).toFixed(2))
      : 0;
  const tradesUsedToday = todaysTrades.length;
  const lastTrade = todaysTrades[todaysTrades.length - 1] ?? null;
  const lastTradeRiskPct = lastTrade?.riskPct ?? null;

  // Check stopping conditions first
  if (rules.maxDailyLossEnabled && dailyLossUsedPct >= rules.maxDailyLossPct) {
    return {
      status: "stop",
      headline: "Stop trading for today",
      reason: `You reached your ${rules.maxDailyLossPct.toFixed(1)}% max daily loss limit (${dailyLossUsedPct.toFixed(1)}% used).`,
      triggeringRule: "Max daily loss",
      dailyLossUsedPct,
      dailyLossLimitPct: rules.maxDailyLossPct,
      tradesUsedToday,
      maxTradesToday: rules.maxTradesDay,
      lastTradeRiskPct,
      maxRiskPerTradePct: rules.maxRiskPct,
      activeNewsEvent: null,
      newsWindowEndsAt: null,
    };
  }

  if (rules.maxTradesEnabled && tradesUsedToday >= rules.maxTradesDay) {
    return {
      status: "stop",
      headline: "Stop trading for today",
      reason: `You reached your daily limit of ${rules.maxTradesDay} trades (${tradesUsedToday} of ${rules.maxTradesDay} used).`,
      triggeringRule: "Max trades per day",
      dailyLossUsedPct,
      dailyLossLimitPct: rules.maxDailyLossPct,
      tradesUsedToday,
      maxTradesToday: rules.maxTradesDay,
      lastTradeRiskPct,
      maxRiskPerTradePct: rules.maxRiskPct,
      activeNewsEvent: null,
      newsWindowEndsAt: null,
    };
  }

  // Check active cool-down after most recent loss
  if (rules.cooldownEnabled && rules.cooldownMin > 0) {
    const nowMs = new Date(nowIso).getTime();
    const latestLoss = [...todaysTrades]
      .reverse()
      .find((t) => (t.pnl ?? 0) < 0);
    if (latestLoss) {
      const refTime = latestLoss.closeTime ?? latestLoss.openTime;
      const elapsedMin = (nowMs - new Date(refTime).getTime()) / (60 * 1000);
      if (elapsedMin >= 0 && elapsedMin < rules.cooldownMin) {
        const remaining = Math.ceil(rules.cooldownMin - elapsedMin);
        return {
          status: "stop",
          headline: "Stop trading for today",
          reason: `Cool-down active after a loss: wait ${remaining} more minute${remaining === 1 ? "" : "s"}.`,
          triggeringRule: "Cool-down after a loss",
          dailyLossUsedPct,
          dailyLossLimitPct: rules.maxDailyLossPct,
          tradesUsedToday,
          maxTradesToday: rules.maxTradesDay,
          lastTradeRiskPct,
          maxRiskPerTradePct: rules.maxRiskPct,
          activeNewsEvent: null,
          newsWindowEndsAt: null,
        };
      }
    }
  }

  // Check News window if News mode is Avoid
  if (rules.newsMode === "avoid") {
    const activeEvent = findNewsWindowEvent(nowIso, newsEvents, rules);
    if (activeEvent) {
      const endMs =
        new Date(activeEvent.scheduledAt).getTime() +
        rules.newsBufferAfterMin * 60 * 1000;
      const endIso = new Date(endMs).toISOString();
      let endTimeFormatted = endIso.slice(11, 16);
      try {
        endTimeFormatted = new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: timezone,
        }).format(new Date(endMs));
      } catch {
        // fallback
      }
      return {
        status: "news_window",
        headline: "News window",
        reason: `News window: your rules say no new trades until ${endTimeFormatted} (${activeEvent.currency} ${activeEvent.event}).`,
        triggeringRule: "News mode (Avoid)",
        dailyLossUsedPct,
        dailyLossLimitPct: rules.maxDailyLossPct,
        tradesUsedToday,
        maxTradesToday: rules.maxTradesDay,
        lastTradeRiskPct,
        maxRiskPerTradePct: rules.maxRiskPct,
        activeNewsEvent: activeEvent,
        newsWindowEndsAt: endIso,
      };
    }
  }

  return {
    status: "clear",
    headline: "Clear to trade",
    reason: "You are inside every limit you set.",
    triggeringRule: null,
    dailyLossUsedPct,
    dailyLossLimitPct: rules.maxDailyLossPct,
    tradesUsedToday,
    maxTradesToday: rules.maxTradesDay,
    lastTradeRiskPct,
    maxRiskPerTradePct: rules.maxRiskPct,
    activeNewsEvent: null,
    newsWindowEndsAt: null,
  };
}

/**
 * Validates rule inputs (RUL-3): error under field if blank, negative or above sensible maximum.
 */
export function validateRuleDraft(draft: RuleVersion): RuleValidationErrors {
  const errors: RuleValidationErrors = {};

  if (
    draft.maxRiskEnabled &&
    (!Number.isFinite(draft.maxRiskPct) ||
      draft.maxRiskPct <= 0 ||
      draft.maxRiskPct > 25)
  ) {
    errors.maxRiskPct = "Enter a risk limit between 0.1% and 25%.";
  }

  if (
    draft.maxDailyLossEnabled &&
    (!Number.isFinite(draft.maxDailyLossPct) ||
      draft.maxDailyLossPct <= 0 ||
      draft.maxDailyLossPct > 50)
  ) {
    errors.maxDailyLossPct = "Enter a daily loss limit between 0.5% and 50%.";
  }

  if (
    draft.maxTradesEnabled &&
    (!Number.isFinite(draft.maxTradesDay) ||
      !Number.isInteger(draft.maxTradesDay) ||
      draft.maxTradesDay < 1 ||
      draft.maxTradesDay > 100)
  ) {
    errors.maxTradesDay = "Enter a whole number between 1 and 100.";
  }

  if (draft.allowedSessionsEnabled) {
    if (!/^\d{2}:\d{2}$/.test(draft.sessionStart)) {
      errors.sessionStart = "Enter a valid start time.";
    }
    if (!/^\d{2}:\d{2}$/.test(draft.sessionEnd)) {
      errors.sessionEnd = "Enter a valid end time.";
    }
  }

  if (
    draft.cooldownEnabled &&
    (!Number.isFinite(draft.cooldownMin) ||
      draft.cooldownMin < 0 ||
      draft.cooldownMin > 480)
  ) {
    errors.cooldownMin = "Enter cool-down minutes between 0 and 480.";
  }

  if (
    draft.newsMode === "avoid" &&
    (!Number.isFinite(draft.newsBufferBeforeMin) ||
      draft.newsBufferBeforeMin < 0 ||
      draft.newsBufferBeforeMin > 180)
  ) {
    errors.newsBufferBeforeMin = "Enter buffer minutes between 0 and 180.";
  }

  if (
    draft.newsMode === "avoid" &&
    (!Number.isFinite(draft.newsBufferAfterMin) ||
      draft.newsBufferAfterMin < 0 ||
      draft.newsBufferAfterMin > 180)
  ) {
    errors.newsBufferAfterMin = "Enter buffer minutes between 0 and 180.";
  }

  return errors;
}
