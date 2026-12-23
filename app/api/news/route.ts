import { NextResponse } from "next/server";
import type { HeadlineItem } from "@/lib/types";
import {
  tagCurrenciesFromHeadline,
  tagDirectionFromHeadline,
  SOURCE_WEIGHTS,
} from "@/worker/index";

export const dynamic = "force-dynamic";

type FinnhubNews = {
  id: number;
  headline: string;
  source: string;
  url: string;
  datetime: number;
};

async function fetchCategory(category: string, key: string): Promise<FinnhubNews[]> {
  const res = await fetch(`https://finnhub.io/api/v1/news?category=${category}`, {
    headers: { "X-Finnhub-Token": key },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Finnhub ${category} returned HTTP ${res.status}`);
  return (await res.json()) as FinnhubNews[];
}

// Rule-based lean until the FinBERT scoring service is deployed.
function leanFromTag(tag: string) {
  if (["Hawkish", "Beat", "Risk-on"].includes(tag)) return { positive: 0.6, negative: 0.1, neutral: 0.3 };
  if (["Dovish", "Miss", "Risk-off"].includes(tag)) return { positive: 0.1, negative: 0.6, neutral: 0.3 };
  return { positive: 0.1, negative: 0.1, neutral: 0.8 };
}

export async function GET() {
  const key = process.env.NEWS_PROVIDER_KEY;
  if (!key) {
    return NextResponse.json({ error: "NEWS_PROVIDER_KEY is not set" }, { status: 500 });
  }
  try {
    const [forex, general] = await Promise.all([
      fetchCategory("forex", key),
      fetchCategory("general", key),
    ]);
    const seen = new Set<number>();
    const items = [...forex, ...general]
      .filter((n) => n.headline && !seen.has(n.id) && seen.add(n.id))
      .sort((a, b) => b.datetime - a.datetime)
      .map((n): HeadlineItem => {
        const { directionTag, matchedText } = tagDirectionFromHeadline(n.headline);
        return {
          id: `finnhub:${n.id}`,
          externalId: String(n.id),
          provider: "finnhub",
          source: n.source,
          title: n.headline,
          url: n.url,
          publishedAt: new Date(n.datetime * 1000).toISOString(),
          currencies: tagCurrenciesFromHeadline(n.headline),
          directionTag,
          tagSource: "keyword",
          matchedText,
          probabilities: leanFromTag(directionTag),
          modelName: "keyword-rules",
          modelVersion: "1",
          sourceWeight: SOURCE_WEIGHTS[n.source] ?? 0.7,
        };
      })
      .filter((h) => h.currencies.length > 0)
      .slice(0, 60);
    return NextResponse.json({ items, fetchedAt: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
}