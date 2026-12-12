import type {
  DirectionTag,
  EventDirectionFlag,
  HeadlineItem,
  SentimentContribution,
  SentimentSnapshot,
  SentimentWindow,
} from "./types";

export const SENTIMENT_FORMULA_VERSION = "1.0";
export const SENTIMENT_MODEL_VERSION = "ProsusAI/finbert@v1.0";

export const SUPPORTED_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "XAU",
  "CHF",
  "AUD",
  "CAD",
  "NZD",
] as const;

export const WINDOW_CONFIG: Record<
  SentimentWindow,
  { durationMin: number; halfLifeMin: number }
> = {
  "15m": { durationMin: 15, halfLifeMin: 15 },
  "1h": { durationMin: 60, halfLifeMin: 30 },
  "4h": { durationMin: 240, halfLifeMin: 90 },
  "24h": { durationMin: 1440, halfLifeMin: 360 },
};

/**
 * Direction tag sign per PRD Section 6.9:
 * +1 supportive: Hawkish, Beat, Risk-on
 * -1 weakening: Dovish, Miss, Risk-off
 * 0 untagged: None
 */
export function getDirectionTagSign(tag: DirectionTag): number {
  switch (tag) {
    case "Hawkish":
    case "Beat":
    case "Risk-on":
      return 1;
    case "Dovish":
    case "Miss":
    case "Risk-off":
      return -1;
    default:
      return 0;
  }
}

/**
 * Classifies a headline tone chip for display (NEWS-3):
 * unclear if max probability < 0.60, otherwise positive / negative / neutral.
 */
export function getHeadlineTone(probs: {
  positive: number;
  negative: number;
  neutral: number;
}): "positive" | "negative" | "neutral" | "unclear" {
  const maxProb = Math.max(probs.positive, probs.negative, probs.neutral);
  if (maxProb < 0.6) return "unclear";
  if (probs.positive >= probs.negative && probs.positive >= probs.neutral) {
    return "positive";
  }
  if (probs.negative >= probs.positive && probs.negative >= probs.neutral) {
    return "negative";
  }
  return "neutral";
}

/**
 * PRD NEWS-8: Event surprise = (actual - forecast) / typicalSurprise,
 * adjusted by direction flag (+1 if higher is better, -1 if higher is worse).
 */
export function calculateEventSurprise(params: {
  actual: number | null;
  forecast: number | null;
  typicalSurprise: number;
  directionFlag: EventDirectionFlag;
}): {
  surprise: number | null;
  outcomeStatus: "upcoming" | "better" | "worse" | "inline";
} {
  const { actual, forecast, typicalSurprise, directionFlag } = params;
  if (actual === null || forecast === null || typicalSurprise <= 0) {
    return { surprise: null, outcomeStatus: "upcoming" };
  }
  const rawDiff = actual - forecast;
  const sign = directionFlag === "higher_better" ? 1 : -1;
  const surprise = Number(((rawDiff / typicalSurprise) * sign).toFixed(2));
  if (Math.abs(surprise) < 0.05) {
    return { surprise, outcomeStatus: "inline" };
  }
  return {
    surprise,
    outcomeStatus: surprise > 0 ? "better" : "worse",
  };
}

/**
 * PRD Section 6.9 Sentiment Formula (version 1):
 * - Intensity = 1 - neutralProbability
 * - Tagged headline: value = tagSign * intensity, k = 1
 * - Untagged headline: value = positiveProb - negativeProb, k = 0.3
 * - Recency decay = 0.5 ^ (ageMin / halfLifeMin)
 * - w_i = decay_i * source_i * k_i
 * - S = sum(w_i * v_i) / sum(w_i)
 */
export function computeHeadlineContribution(params: {
  headline: HeadlineItem;
  computedAtIso: string;
  halfLifeMin: number;
}): SentimentContribution {
  const { headline, computedAtIso, halfLifeMin } = params;
  const ageMin = Math.max(
    0,
    (new Date(computedAtIso).getTime() -
      new Date(headline.publishedAt).getTime()) /
      (60 * 1000)
  );
  const tagSign = getDirectionTagSign(headline.directionTag);
  const isTagged = tagSign !== 0;

  const intensity = 1 - headline.probabilities.neutral;
  const value = isTagged
    ? tagSign * intensity
    : headline.probabilities.positive - headline.probabilities.negative;
  const k = isTagged ? 1 : 0.3;
  const decay = Math.pow(0.5, ageMin / halfLifeMin);
  const weight = decay * headline.sourceWeight * k;
  const contribution = weight * value;

  return {
    headlineId: headline.id,
    title: headline.title,
    source: headline.source,
    publishedAt: headline.publishedAt,
    directionTag: headline.directionTag,
    tagSign,
    intensity: Number(intensity.toFixed(4)),
    value: Number(value.toFixed(4)),
    ageMin: Number(ageMin.toFixed(2)),
    halfLifeMin,
    decay: Number(decay.toFixed(6)),
    sourceWeight: headline.sourceWeight,
    k,
    weight: Number(weight.toFixed(6)),
    contribution: Number(contribution.toFixed(6)),
    probabilities: headline.probabilities,
  };
}

/**
 * Computes a complete SentimentSnapshot for one currency & window.
 */
export function computeCurrencySentimentSnapshot(params: {
  currency: string;
  window: SentimentWindow;
  headlines: HeadlineItem[];
  computedAtIso: string;
  halfLifeMinOverride?: number;
  history24h?: { time: string; score: number }[];
}): SentimentSnapshot {
  const {
    currency,
    window,
    headlines,
    computedAtIso,
    halfLifeMinOverride,
    history24h = [],
  } = params;

  const cfg = WINDOW_CONFIG[window];
  const halfLifeMin = halfLifeMinOverride ?? cfg.halfLifeMin;
  const nowMs = new Date(computedAtIso).getTime();
  const minMs = nowMs - cfg.durationMin * 60 * 1000;

  const matching = headlines.filter((h) => {
    const pubMs = new Date(h.publishedAt).getTime();
    return (
      h.currencies.includes(currency) && pubMs <= nowMs && pubMs >= minMs
    );
  });

  const contributions = matching
    .map((headline) =>
      computeHeadlineContribution({
        headline,
        computedAtIso,
        halfLifeMin,
      })
    )
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  const sumWeights = contributions.reduce((s, c) => s + c.weight, 0);
  const sumContributions = contributions.reduce(
    (s, c) => s + c.contribution,
    0
  );

  const rawScore = sumWeights > 0 ? sumContributions / sumWeights : 0;
  const clampedScore = Math.max(-1, Math.min(1, rawScore));

  return {
    id: `snap-${currency}-${window}-${computedAtIso}`,
    currency,
    window,
    score: Number(clampedScore.toFixed(2)),
    headlineCount: contributions.length,
    formulaVersion: SENTIMENT_FORMULA_VERSION,
    modelVersion: SENTIMENT_MODEL_VERSION,
    halfLifeMin,
    computedAt: computedAtIso,
    contributions,
    history24h,
  };
}

/**
 * PRD NEWS-7: Pair score = base currency score - quote currency score.
 */
export function computePairScore(baseScore: number, quoteScore: number): number {
  return Number((baseScore - quoteScore).toFixed(2));
}

/**
 * PRD NEWS-9: Fixed-template "why" summary (no free-text AI).
 */
export function buildFixedTemplateSummary(snapshot: SentimentSnapshot): {
  summary: string;
  evidenceStrength: {
    headlineCount: number;
    agreementPct: number;
    avgAgeMin: number;
    taggedSharePct: number;
  };
} {
  const { contributions, currency, score, window } = snapshot;
  if (contributions.length === 0) {
    return {
      summary: `No scored headlines mentioned ${currency} in the ${window} window, so the sentiment reading is neutral (0.00).`,
      evidenceStrength: {
        headlineCount: 0,
        agreementPct: 0,
        avgAgeMin: 0,
        taggedSharePct: 0,
      },
    };
  }

  const signDir = score >= 0 ? 1 : -1;
  const sameDirectionCount = contributions.filter((c) =>
    score === 0 ? true : c.value * signDir > 0
  ).length;
  const agreementPct = Math.round(
    (sameDirectionCount / contributions.length) * 100
  );
  const avgAgeMin = Math.round(
    contributions.reduce((s, c) => s + c.ageMin, 0) / contributions.length
  );
  const taggedCount = contributions.filter(
    (c) => c.directionTag !== "None"
  ).length;
  const taggedSharePct = Math.round(
    (taggedCount / contributions.length) * 100
  );

  const topDriver = contributions[0];
  const toneWord =
    score >= 0.15 ? "supportive" : score <= -0.15 ? "weakening" : "mixed/neutral";
  const signFormatted = `${score >= 0 ? "+" : ""}${score.toFixed(2)}`;

  const summary =
    `${currency} reads ${toneWord} (${signFormatted}) over the ${window} window across ${contributions.length} headline${contributions.length === 1 ? "" : "s"} ` +
    `(${agreementPct}% aligned, ${taggedSharePct}% direction-tagged). ` +
    `Largest driver: "${topDriver.title}" (${topDriver.directionTag !== "None" ? topDriver.directionTag : "untagged"}, contribution ${topDriver.contribution >= 0 ? "+" : ""}${topDriver.contribution.toFixed(3)}).`;

  return {
    summary,
    evidenceStrength: {
      headlineCount: contributions.length,
      agreementPct,
      avgAgeMin,
      taggedSharePct,
    },
  };
}
