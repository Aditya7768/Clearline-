import { describe, expect, it } from "vitest";
import {
  buildFixedTemplateSummary,
  calculateEventSurprise,
  computeCurrencySentimentSnapshot,
  computePairScore,
} from "./sentiment";
import type { HeadlineItem } from "./types";

describe("lib/sentiment — PRD Section 6.9 Golden Test", () => {
  const computedAtIso = "2026-12-07T14:00:00.000Z";

  const goldenHeadlines: HeadlineItem[] = [
    {
      id: "h-1",
      externalId: "ext-1",
      provider: "Reuters",
      source: "Reuters",
      title: "Fed officials signal more rate hikes may be needed",
      url: "https://example.com/1",
      publishedAt: "2026-12-07T13:50:00.000Z", // 10 min ago
      currencies: ["USD"],
      directionTag: "Hawkish", // +1, intensity 0.70 => neutral 0.30
      tagSource: "keyword",
      probabilities: { positive: 0.1, negative: 0.6, neutral: 0.3 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "h-2",
      externalId: "ext-2",
      provider: "Bloomberg",
      source: "Bloomberg",
      title: "Weak consumer confidence reading",
      url: "https://example.com/2",
      publishedAt: "2026-12-07T13:40:00.000Z", // 20 min ago
      currencies: ["USD"],
      directionTag: "Miss", // -1, intensity 0.85 => neutral 0.15
      tagSource: "keyword",
      probabilities: { positive: 0.05, negative: 0.8, neutral: 0.15 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "h-3",
      externalId: "ext-3",
      provider: "Financial Times",
      source: "Financial Times",
      title: "US jobs growth beats forecast",
      url: "https://example.com/3",
      publishedAt: "2026-12-07T13:30:00.000Z", // 30 min ago
      currencies: ["USD"],
      directionTag: "Beat", // +1, intensity 0.90 => neutral 0.10
      tagSource: "keyword",
      probabilities: { positive: 0.85, negative: 0.05, neutral: 0.1 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    },
    {
      id: "h-4",
      externalId: "ext-4",
      provider: "MarketWatch",
      source: "MarketWatch",
      title: "Oil slump eases inflation worries",
      url: "https://example.com/4",
      publishedAt: "2026-12-07T13:00:00.000Z", // 60 min ago
      currencies: ["USD"],
      directionTag: "None", // untagged: value = pos - neg = +0.40, k = 0.3
      tagSource: "keyword",
      probabilities: { positive: 0.55, negative: 0.15, neutral: 0.3 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 0.8,
    },
  ];

  it("reproduces the exact PRD golden test numbers: USD +0.25 and EUR/USD -0.35", () => {
    const usdSnapshot = computeCurrencySentimentSnapshot({
      currency: "USD",
      window: "1h",
      headlines: goldenHeadlines,
      computedAtIso,
    });

    expect(usdSnapshot.headlineCount).toBe(4);
    expect(usdSnapshot.score).toBe(0.25);

    const sumW = usdSnapshot.contributions.reduce((s, c) => s + c.weight, 0);
    const sumC = usdSnapshot.contributions.reduce((s, c) => s + c.contribution, 0);
    expect(sumW).toBeCloseTo(1.984, 2);
    expect(sumC).toBeCloseTo(0.494, 2);

    const eurusd = computePairScore(-0.1, usdSnapshot.score);
    expect(eurusd).toBe(-0.35);
  });

  it("weighs older headlines less and untagged headlines less than tagged ones", () => {
    const snap = computeCurrencySentimentSnapshot({
      currency: "USD",
      window: "1h",
      headlines: goldenHeadlines,
      computedAtIso,
    });
    const h10 = snap.contributions.find((c) => c.headlineId === "h-1")!;
    const h30 = snap.contributions.find((c) => c.headlineId === "h-3")!;
    const h60 = snap.contributions.find((c) => c.headlineId === "h-4")!;

    expect(h10.weight).toBeGreaterThan(h30.weight);
    expect(h60.k).toBe(0.3);
    expect(h10.k).toBe(1);
  });

  it("computes event surprise adjusted by direction flag (NEWS-8)", () => {
    const claimsBeat = calculateEventSurprise({
      actual: 214,
      forecast: 220,
      typicalSurprise: 5,
      directionFlag: "higher_worse", // lower unemployment claims is better
    });
    expect(claimsBeat.outcomeStatus).toBe("better");
    expect(claimsBeat.surprise).toBe(1.2);

    const cpiHot = calculateEventSurprise({
      actual: 0.4,
      forecast: 0.3,
      typicalSurprise: 0.1,
      directionFlag: "higher_worse",
    });
    expect(cpiHot.outcomeStatus).toBe("worse");
    expect(cpiHot.surprise).toBe(-1.0);
  });

  it("builds fixed-template why summary without AI free text", () => {
    const snap = computeCurrencySentimentSnapshot({
      currency: "USD",
      window: "1h",
      headlines: goldenHeadlines,
      computedAtIso,
    });
    const explainer = buildFixedTemplateSummary(snap);
    expect(explainer.summary).toContain("USD reads supportive (+0.25)");
    expect(explainer.evidenceStrength.headlineCount).toBe(4);
    expect(explainer.evidenceStrength.taggedSharePct).toBe(75);
  });
});
