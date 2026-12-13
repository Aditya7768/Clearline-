import { NextResponse } from "next/server";
import calendar from "@/data/calendar.json";
import { enrichCalendarEvent } from "@/worker/index";
import type { RawProviderEvent } from "@/worker/index";

type Entry = {
  id: string;
  currency: string;
  impact: "high" | "medium" | "low";
  event: string;
  date: string;
  timeUtc: string;
  actual: number | null;
  forecast: number | null;
  previous: number | null;
  unit: string;
};

export async function GET() {
  const entries = (calendar as unknown as { events: Entry[] }).events;
  const events = entries.map((e) => {
    const raw: RawProviderEvent = {
      externalId: e.id,
      provider: "manual",
      currency: e.currency,
      impact: e.impact,
      event: e.event,
      scheduledAt: new Date(`${e.date}T${e.timeUtc}:00Z`).toISOString(),
      actual: e.actual,
      forecast: e.forecast,
      previous: e.previous,
      unit: e.unit,
    };
    return enrichCalendarEvent(raw);
  });
  return NextResponse.json({
    events,
    source: "manual",
    fetchedAt: new Date().toISOString(),
  });
}