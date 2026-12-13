/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Trade } from "@/lib/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENTRY_METHODS = ["manual", "quick", "csv", "statement", "broker", "console_paper", "console_broker"];
const num = (v: any): number | null => (v === null || v === undefined ? null : Number(v));

// Local ids like "tr-123-ab" are not UUIDs, so derive a stable UUID from user + id.
async function toDbId(userId: string, id: string): Promise<string> {
  if (UUID_RE.test(id)) return id;
  const data = new TextEncoder().encode(`${userId}:${id}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const b = hash.slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function toRow(t: Trade, userId: string) {
  return {
    id: await toDbId(userId, t.id),
    user_id: userId,
    ticket: t.ticket ?? null,
    symbol: t.symbol,
    direction: String(t.direction).toLowerCase().startsWith("b") ? "Buy" : "Sell",
    open_time: t.openTime,
    close_time: t.closeTime ?? null,
    entry: t.entry,
    exit: t.exit ?? null,
    stop_loss: t.stopLoss ?? null,
    take_profit: t.takeProfit ?? null,
    lots: t.lots,
    fees: t.fees ?? 0,
    pnl: t.pnl ?? null,
    risk_pct: t.riskPct ?? null,
    r_multiple: t.rMultiple ?? null,
    setup_tag: t.setupTag ?? null,
    emotion_tag: t.emotionTag ?? null,
    followed_plan: t.followedPlan ?? null,
    notes: t.notes ?? "",
    broke_rules: t.brokeRules ?? [],
    entry_method: ENTRY_METHODS.includes(t.entryMethod) ? t.entryMethod : "manual",
    source_ref: t.sourceRef ?? null,
    near_news: !!t.nearNews,
    news_mode: t.newsMode === "avoid" ? "avoid" : "ignore",
    deleted_at: t.deletedAt ?? null,
    updated_at: new Date().toISOString(),
  };
}

function fromRow(r: Record<string, any>): Trade {
  return {
    id: r.id,
    userId: r.user_id,
    ticket: r.ticket ?? null,
    symbol: r.symbol,
    direction: r.direction,
    openTime: new Date(r.open_time).toISOString(),
    closeTime: r.close_time ? new Date(r.close_time).toISOString() : null,
    entry: Number(r.entry),
    exit: num(r.exit),
    stopLoss: num(r.stop_loss),
    takeProfit: num(r.take_profit),
    lots: Number(r.lots),
    fees: Number(r.fees ?? 0),
    pnl: num(r.pnl),
    riskPct: num(r.risk_pct),
    rMultiple: num(r.r_multiple),
    setupTag: r.setup_tag ?? null,
    emotionTag: r.emotion_tag ?? null,
    followedPlan: r.followed_plan ?? null,
    notes: r.notes ?? "",
    brokeRules: r.broke_rules ?? [],
    entryMethod: r.entry_method,
    sourceRef: r.source_ref ?? null,
    nearNews: !!r.near_news,
    newsMode: r.news_mode,
    deletedAt: r.deleted_at ?? null,
  } as Trade;
}

export async function loadTrades(sb: SupabaseClient, userId: string) {
  const { data, error } = await sb
    .from("trades")
    .select("*")
    .eq("user_id", userId)
    .order("open_time", { ascending: true });
  if (error) return { trades: [] as Trade[], error: error.message };
  return { trades: (data ?? []).map(fromRow), error: null as string | null };
}

export async function saveTrades(sb: SupabaseClient, userId: string, trades: Trade[]) {
  if (trades.length === 0) return null;
  const rows = await Promise.all(trades.map((t) => toRow(t, userId)));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await sb.from("trades").upsert(rows.slice(i, i + 200), { onConflict: "id" });
    if (error) return error.message;
  }
  return null;
}