"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  Flag,
  Radio,
  RefreshCw,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Modal,
} from "@/components/ui";
import {
  formatCountdown,
  formatRelativeAge,
  formatTimeInTz,
} from "@/lib/format";
import {
  buildFixedTemplateSummary,
  computeCurrencySentimentSnapshot,
  computePairScore,
  getHeadlineTone,
  SUPPORTED_CURRENCIES,
} from "@/lib/sentiment";
import { useStore } from "@/lib/store";
import type { SentimentSnapshot, SentimentWindow } from "@/lib/types";

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function NewsPage() {
  const {
    profile,
    updateProfile,
    activeTrades,
    currentRules,
    nowMs,
    newsEvents,
    headlines,
    lastNewsUpdateMs,
    isNewsStale,
    simulateLiveHeadlineAndRelease,
    getSentimentSnapshots,
    reportWrongTag,
    pushToast,
  } = useStore();

  const [windowSel, setWindowSel] = useState<SentimentWindow>("1h");
  const [selectedCurrencyFilter, setSelectedCurrencyFilter] =
    useState<string>("ALL");
  const [explainerSnapshot, setExplainerSnapshot] =
    useState<SentimentSnapshot | null>(null);
  const [reproducedScore, setReproducedScore] = useState<number | null>(null);
  const [reportingHeadlineId, setReportingHeadlineId] = useState<string | null>(
    null
  );
  const [suggestedTag, setSuggestedTag] = useState("Neutral / None");

  // Pair score selector (NEWS-7)
  const [pairBase, setPairBase] = useState("EUR");
  const [pairQuote, setPairQuote] = useState("USD");

  // Calendar filters (NEWS-1)
  const [calWeek, setCalWeek] = useState<"week" | "today" | "next48">("week");
  const [calCurrency, setCalCurrency] = useState("ALL");
  const [calImpact, setCalImpact] = useState("ALL");

  // Headlines filter (NEWS-3)
  const [toneFilter, setToneFilter] = useState("ALL");

  const snapshots = useMemo(
    () => getSentimentSnapshots(windowSel),
    [getSentimentSnapshots, windowSel]
  );

  const baseSnap = snapshots.find((s) => s.currency === pairBase);
  const quoteSnap = snapshots.find((s) => s.currency === pairQuote);
  const pairScore = computePairScore(
    baseSnap?.score ?? 0,
    quoteSnap?.score ?? 0
  );

  const filteredCalendar = useMemo(() => {
    return newsEvents
      .filter((ev) => {
        if (calCurrency !== "ALL" && ev.currency !== calCurrency) return false;
        if (calImpact === "high" && ev.impact !== "high") return false;
        if (calImpact === "medium" && ev.impact === "low") return false;
        const evMs = new Date(ev.scheduledAt).getTime();
        if (calWeek === "today") {
          const sameDay =
            new Date(ev.scheduledAt).toISOString().slice(0, 10) ===
            new Date(nowMs).toISOString().slice(0, 10);
          if (!sameDay) return false;
        } else if (calWeek === "next48") {
          if (evMs < nowMs - 3600000 || evMs > nowMs + 48 * 3600000) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }, [newsEvents, calCurrency, calImpact, calWeek, nowMs]);

  const filteredHeadlines = useMemo(() => {
    return headlines.filter((h) => {
      const tone = getHeadlineTone(h.probabilities);
      if (toneFilter !== "ALL" && tone !== toneFilter) return false;
      if (
        selectedCurrencyFilter !== "ALL" &&
        !h.currencies.includes(selectedCurrencyFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [headlines, toneFilter, selectedCurrencyFilter]);

  // News vs Quiet Periods Analytics (NEWS-12: shown only with >= 20 trades in each group)
  const newsAnalytics = useMemo(() => {
    const nearTrades = activeTrades.filter((t) => t.nearNews && t.pnl !== null);
    const quietTrades = activeTrades.filter(
      (t) => !t.nearNews && t.pnl !== null
    );
    const hasEnoughSample = nearTrades.length >= 20 && quietTrades.length >= 20;

    const sumR = (list: typeof activeTrades) =>
      list.reduce((s, t) => s + (t.rMultiple ?? 0), 0);
    const winPct = (list: typeof activeTrades) =>
      list.length > 0
        ? (list.filter((t) => (t.pnl ?? 0) > 0).length / list.length) * 100
        : 0;

    return {
      nearCount: nearTrades.length,
      quietCount: quietTrades.length,
      hasEnoughSample,
      nearR: sumR(nearTrades),
      quietR: sumR(quietTrades),
      nearWinPct: winPct(nearTrades),
      quietWinPct: winPct(quietTrades),
    };
  }, [activeTrades]);

  const explainerDetails = useMemo(() => {
    if (!explainerSnapshot) return null;
    const { summary, evidenceStrength } =
      buildFixedTemplateSummary(explainerSnapshot);
    const sumW = explainerSnapshot.contributions.reduce(
      (s, c) => s + c.weight,
      0
    );
    const sumC = explainerSnapshot.contributions.reduce(
      (s, c) => s + c.contribution,
      0
    );
    return { summary, evidenceStrength, sumW, sumC };
  }, [explainerSnapshot]);

  function handleEnableBrowserAlerts() {
    if (typeof window !== "undefined" && "Notification" in window) {
      Notification.requestPermission().then((perm) => {
        pushToast({
          tone: perm === "granted" ? "positive" : "info",
          title:
            perm === "granted"
              ? `Browser alerts enabled (${profile.alertLeadMinutes}m lead)`
              : "In-app alerts active",
        });
      });
    }
  }

  function handleReproduceScore() {
    if (!explainerSnapshot) return;
    const recomputed = computeCurrencySentimentSnapshot({
      currency: explainerSnapshot.currency,
      window: explainerSnapshot.window,
      headlines,
      computedAtIso: explainerSnapshot.computedAt,
      halfLifeMinOverride: explainerSnapshot.halfLifeMin,
    });
    setReproducedScore(recomputed.score);
    pushToast({
      tone: "positive",
      title: "Score reproduced",
      message: `${explainerSnapshot.currency} (${explainerSnapshot.window}) recomputed to ${recomputed.score >= 0 ? "+" : ""}${recomputed.score.toFixed(2)} using formula v${recomputed.formulaVersion}.`,
    });
  }

  function exportSnapshotJson(snap: SentimentSnapshot) {
    downloadBlob(
      `clearline_sentiment_${snap.currency}_${snap.window}.json`,
      JSON.stringify(snap, null, 2),
      "application/json"
    );
  }

  function exportSnapshotCsv(snap: SentimentSnapshot) {
    const header =
      "Currency,Window,Score,FormulaVersion,ModelVersion,HalfLifeMin,Headline,Source,DirectionTag,AgeMin,Decay,SourceWeight,k,Weight,Value,Contribution";
    const rows = snap.contributions.map((c) =>
      [
        snap.currency,
        snap.window,
        snap.score.toFixed(2),
        snap.formulaVersion,
        snap.modelVersion,
        snap.halfLifeMin,
        `"${c.title.replace(/"/g, '""')}"`,
        `"${c.source}"`,
        c.directionTag,
        c.ageMin,
        c.decay,
        c.sourceWeight,
        c.k,
        c.weight,
        c.value,
        c.contribution,
      ].join(",")
    );
    downloadBlob(
      `clearline_sentiment_${snap.currency}_${snap.window}.csv`,
      [header, ...rows].join("\n"),
      "text/csv"
    );
  }

  return (
    <AppShell title="News & Sentiment">
      {/* Real-time Stream & Alert Controls (NEWS-13 & Staleness target) */}
      <Card className="py-3 px-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {isNewsStale ? (
            <Badge tone="negative">
              Data may be out of date · Last update{" "}
              {formatRelativeAge(new Date(lastNewsUpdateMs).toISOString(), nowMs)}
            </Badge>
          ) : (
            <Badge tone="positive">
              <Radio className="w-3.5 h-3.5" />
              Live feed active · Updated{" "}
              {formatRelativeAge(new Date(lastNewsUpdateMs).toISOString(), nowMs)}
            </Badge>
          )}
          <span className="font-body text-[12px] text-light-on-surface-variant">
            Click any currency score to open the Sentiment Explainer
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="alert-lead"
            className="font-label text-[12px] font-semibold text-light-on-surface-variant"
          >
            Event alert:
          </label>
          <select
            id="alert-lead"
            value={profile.alertLeadMinutes}
            onChange={(e) =>
              updateProfile({ alertLeadMinutes: Number(e.target.value) })
            }
            className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2 py-1 text-[12px]"
          >
            <option value={5}>5 min before</option>
            <option value={15}>15 min before</option>
            <option value={30}>30 min before</option>
          </select>
          <Button
            size="sm"
            variant="secondary"
            onClick={handleEnableBrowserAlerts}
          >
            <Bell className="w-3.5 h-3.5" />
            Notify me
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={simulateLiveHeadlineAndRelease}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Simulate live release
          </Button>
        </div>
      </Card>

      {/* Section 1: Currency Sentiment Board (NEWS-6, NEWS-7) */}
      <Card className="flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[18px] font-semibold">
              Currency sentiment board
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Weighted headline tone and direction over the selected window. Click any tile to inspect its calculation.
            </p>
          </div>
          <div
            role="group"
            aria-label="Sentiment window"
            className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-0.5"
          >
            {(["15m", "1h", "4h", "24h"] as SentimentWindow[]).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={windowSel === w}
                onClick={() => setWindowSel(w)}
                className={`px-3 py-1 rounded-sm font-label text-[12px] font-semibold cursor-pointer ${
                  windowSel === w
                    ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface"
                    : "text-light-on-surface-variant"
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </header>

        {/* 9 Currency Heat Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
          {snapshots.map((item) => {
            const isPos = item.score >= 0.15;
            const isNeg = item.score <= -0.15;
            const toneBg = isPos
              ? "bg-positive-container text-on-positive-container border-positive/30"
              : isNeg
              ? "bg-negative-container text-on-negative-container border-negative/30"
              : "bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant";
            return (
              <button
                key={item.currency}
                type="button"
                onClick={() => {
                  setReproducedScore(null);
                  setExplainerSnapshot(item);
                  setSelectedCurrencyFilter((prev) =>
                    prev === item.currency ? "ALL" : item.currency
                  );
                }}
                className={`p-3 rounded-lg border text-left flex flex-col gap-1 transition-all hover:ring-2 hover:ring-light-primary cursor-pointer ${toneBg} ${
                  selectedCurrencyFilter === item.currency
                    ? "ring-2 ring-light-primary"
                    : ""
                }`}
              >
                <span className="font-label text-[13px] font-semibold">
                  {item.currency}
                </span>
                <span className="font-headline text-[18px] font-bold tabular-nums">
                  {item.score >= 0 ? "+" : ""}
                  {item.score.toFixed(2)}
                </span>
                <span className="font-body text-[12px] opacity-85 tabular-nums">
                  {item.headlineCount} headlines
                </span>
              </button>
            );
          })}
        </div>

        {/* Pair Score Bar (NEWS-7) */}
        <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-label font-semibold text-light-on-surface-variant">
              Pair score:
            </span>
            <select
              aria-label="Base currency"
              value={pairBase}
              onChange={(e) => setPairBase(e.target.value)}
              className="rounded border border-light-outline-variant px-2 py-1 font-mono text-[12px] bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span>/</span>
            <select
              aria-label="Quote currency"
              value={pairQuote}
              onChange={(e) => setPairQuote(e.target.value)}
              className="rounded border border-light-outline-variant px-2 py-1 font-mono text-[12px] bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="font-mono text-[13px] tabular-nums ml-1">
              ({(baseSnap?.score ?? 0).toFixed(2)}) − (
              {(quoteSnap?.score ?? 0).toFixed(2)}) ={" "}
              <strong
                className={
                  pairScore >= 0
                    ? "text-positive dark:text-emerald-400"
                    : "text-negative dark:text-red-400"
                }
              >
                {pairScore >= 0 ? "+" : ""}
                {pairScore.toFixed(2)}
              </strong>
            </span>
          </div>

          <p className="font-body text-[12px] text-light-on-surface-variant">
            This describes how current headlines read. It is not a forecast. This is not financial advice.
          </p>
        </div>
      </Card>

      {/* Section 2: Economic Calendar (NEWS-1, NEWS-8) */}
      <Card noPadding className="overflow-hidden">
        <header className="px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[18px] font-semibold">
              Economic calendar
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Scheduled releases in your time zone ({profile.timezone})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Calendar timeframe"
              value={calWeek}
              onChange={(e) =>
                setCalWeek(e.target.value as "week" | "today" | "next48")
              }
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-1.5 font-label text-[12px] font-semibold"
            >
              <option value="week">This week</option>
              <option value="today">Today</option>
              <option value="next48">Next 48 hours</option>
            </select>
            <select
              aria-label="Calendar currency"
              value={calCurrency}
              onChange={(e) => setCalCurrency(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-1.5 font-label text-[12px] font-semibold"
            >
              <option value="ALL">All currencies</option>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Calendar impact"
              value={calImpact}
              onChange={(e) => setCalImpact(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-1.5 font-label text-[12px] font-semibold"
            >
              <option value="ALL">All impact</option>
              <option value="high">High only</option>
              <option value="medium">Medium+</option>
            </select>
          </div>
        </header>

        <DataTable
          headers={
            <>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Time
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Currency
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Impact
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Event
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                Actual
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                Forecast
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                Previous
              </th>
            </>
          }
        >
          {filteredCalendar.length === 0 ? (
            <tr>
              <td
                colSpan={7}
                className="px-4 py-6 text-center text-[14px] text-light-on-surface-variant"
              >
                No scheduled events match these filters. Try switching to &ldquo;This week&rdquo; or &ldquo;All currencies&rdquo;.
              </td>
            </tr>
          ) : (
            filteredCalendar.map((ev) => {
              const countdown =
                ev.actual === null &&
                new Date(ev.scheduledAt).getTime() > nowMs
                  ? formatCountdown(ev.scheduledAt, nowMs)
                  : null;
              return (
                <tr key={ev.id}>
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                    {formatTimeInTz(ev.scheduledAt, profile.timezone)}
                    {countdown && (
                      <span className="ml-2 text-[11px] text-warning font-semibold">
                        in {countdown}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-label text-[12px] font-semibold">
                    {ev.currency}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 font-label text-[12px] font-semibold ${
                        ev.impact === "high"
                          ? "text-negative dark:text-red-400"
                          : ev.impact === "medium"
                          ? "text-warning dark:text-amber-400"
                          : "text-light-on-surface-variant"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          ev.impact === "high"
                            ? "bg-negative"
                            : ev.impact === "medium"
                            ? "bg-warning"
                            : "bg-light-outline"
                        }`}
                      />
                      {ev.impact === "high"
                        ? "High"
                        : ev.impact === "medium"
                        ? "Medium"
                        : "Low"}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-body text-[14px]">
                    {ev.event}
                    <span className="ml-2 font-mono text-[11px] text-light-on-surface-variant">
                      ({ev.provider})
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] tabular-nums">
                    {ev.actual !== null ? (
                      <span
                        className={
                          ev.outcomeStatus === "better"
                            ? "text-positive dark:text-emerald-400 font-semibold"
                            : ev.outcomeStatus === "worse"
                            ? "text-negative dark:text-red-400 font-semibold"
                            : ""
                        }
                      >
                        {ev.actual}
                        {ev.unit}{" "}
                        {ev.outcomeStatus === "better"
                          ? "(Better)"
                          : ev.outcomeStatus === "worse"
                          ? "(Worse)"
                          : ""}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                    {ev.forecast !== null ? `${ev.forecast}${ev.unit}` : "—"}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                    {ev.previous !== null ? `${ev.previous}${ev.unit}` : "—"}
                  </td>
                </tr>
              );
            })
          )}
        </DataTable>
      </Card>

      {/* Section 3: Live Headlines Feed (NEWS-3, NEWS-4) */}
      <Card className="flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[18px] font-semibold">
              Headlines feed
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Market headlines scored for wording tone and tagged by currency.{" "}
              {selectedCurrencyFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSelectedCurrencyFilter("ALL")}
                  className="text-light-primary dark:text-dark-primary font-semibold hover:underline cursor-pointer"
                >
                  Showing {selectedCurrencyFilter} (clear)
                </button>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter headlines by currency"
              value={selectedCurrencyFilter}
              onChange={(e) => setSelectedCurrencyFilter(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-1.5 font-label text-[12px] font-semibold"
            >
              <option value="ALL">All currencies</option>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter headlines by tone"
              value={toneFilter}
              onChange={(e) => setToneFilter(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-1.5 font-label text-[12px] font-semibold"
            >
              <option value="ALL">All tones</option>
              <option value="positive">Positive</option>
              <option value="negative">Negative</option>
              <option value="neutral">Neutral</option>
              <option value="unclear">Unclear (&lt;0.60)</option>
            </select>
          </div>
        </header>

        <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {filteredHeadlines.map((h) => {
            const tone = getHeadlineTone(h.probabilities);
            return (
              <li
                key={h.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 text-[12px] text-light-on-surface-variant">
                    <span className="font-mono tabular-nums">
                      {formatRelativeAge(h.publishedAt, nowMs)}
                    </span>
                    <span>·</span>
                    <span className="font-label font-semibold">{h.source}</span>
                  </div>
                  <a
                    href={h.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-body text-[14px] hover:text-light-primary dark:hover:text-dark-primary hover:underline inline-flex items-center gap-1.5"
                  >
                    <span>{h.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {h.currencies.map((c) => (
                    <span
                      key={c}
                      className="px-2 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px]"
                    >
                      {c}
                    </span>
                  ))}
                  {h.directionTag !== "None" && (
                    <Badge tone="accent">{h.directionTag}</Badge>
                  )}
                  <Badge
                    tone={
                      tone === "positive"
                        ? "positive"
                        : tone === "negative"
                        ? "negative"
                        : "neutral"
                    }
                  >
                    Tone: {tone}
                  </Badge>
                </div>
              </li>
            );
          })}
        </ul>

        <footer className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
          <p className="font-body text-[13px] text-light-on-surface-variant">
            This describes how current headlines read. It is not a forecast. This is not financial advice.
          </p>
        </footer>
      </Card>

      {/* Section 4: News vs Quiet Periods Analytics (NEWS-12: >= 20 in each group) */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-headline text-[18px] font-semibold">
            Your performance around news
          </h2>
          <span className="font-body text-[13px] text-light-on-surface-variant">
            Active news mode:{" "}
            <strong className="capitalize">
              {currentRules.newsMode}
            </strong>
          </span>
        </div>

        {!newsAnalytics.hasEnoughSample ? (
          <Card>
            <p className="font-body text-[14px] text-light-on-surface-variant">
              News-window analytics appear once you have at least 20 closed trades in each group ({newsAnalytics.nearCount}/20 near news · {newsAnalytics.quietCount}/20 in quiet periods).
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="flex flex-col gap-2">
              <header className="flex items-center justify-between">
                <h3 className="font-title text-[15px] font-semibold">
                  Trades during news windows
                </h3>
                <Badge tone="warning">{newsAnalytics.nearCount} trades</Badge>
              </header>
              <div className="flex items-baseline gap-3">
                <span
                  className={`font-headline text-[24px] font-bold tabular-nums ${
                    newsAnalytics.nearR >= 0 ? "text-positive" : "text-negative"
                  }`}
                >
                  {newsAnalytics.nearR >= 0 ? "+" : ""}
                  {newsAnalytics.nearR.toFixed(1)}R
                </span>
                <span className="text-[13px] text-light-on-surface-variant tabular-nums">
                  Win rate {newsAnalytics.nearWinPct.toFixed(1)}%
                </span>
              </div>
            </Card>
            <Card className="flex flex-col gap-2">
              <header className="flex items-center justify-between">
                <h3 className="font-title text-[15px] font-semibold">
                  Trades in quiet periods
                </h3>
                <Badge tone="positive">{newsAnalytics.quietCount} trades</Badge>
              </header>
              <div className="flex items-baseline gap-3">
                <span
                  className={`font-headline text-[24px] font-bold tabular-nums ${
                    newsAnalytics.quietR >= 0 ? "text-positive" : "text-negative"
                  }`}
                >
                  {newsAnalytics.quietR >= 0 ? "+" : ""}
                  {newsAnalytics.quietR.toFixed(1)}R
                </span>
                <span className="text-[13px] text-light-on-surface-variant tabular-nums">
                  Win rate {newsAnalytics.quietWinPct.toFixed(1)}%
                </span>
              </div>
            </Card>
          </div>
        )}
      </section>

      {/* Sentiment Explainer Modal (NEWS-9, NEWS-10) */}
      <Modal
        open={explainerSnapshot !== null}
        onClose={() => setExplainerSnapshot(null)}
        title={
          explainerSnapshot
            ? `Sentiment Explainer — ${explainerSnapshot.currency} (${explainerSnapshot.window})`
            : "Sentiment Explainer"
        }
        subtitle={
          explainerSnapshot
            ? `Formula v${explainerSnapshot.formulaVersion} · Model ${explainerSnapshot.modelVersion} · Half-life ${explainerSnapshot.halfLifeMin}m`
            : undefined
        }
        maxWidth="max-w-4xl"
      >
        {explainerSnapshot && explainerDetails && (
          <div className="flex flex-col gap-5">
            {/* Fixed-template Why Summary + Evidence Strength */}
            <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container p-4 flex flex-col gap-3">
              <p className="font-body text-[14px] leading-relaxed">
                {explainerDetails.summary}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-light-outline-variant/60">
                <div>
                  <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
                    Headlines
                  </span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums">
                    {explainerDetails.evidenceStrength.headlineCount}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
                    Agreement
                  </span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums">
                    {explainerDetails.evidenceStrength.agreementPct}%
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
                    Average age
                  </span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums">
                    {explainerDetails.evidenceStrength.avgAgeMin} min
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
                    Direction-tagged
                  </span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums">
                    {explainerDetails.evidenceStrength.taggedSharePct}%
                  </span>
                </div>
              </div>
            </div>

            {/* Formula with real numbers */}
            <div className="rounded-lg border border-light-outline-variant p-3.5 font-mono text-[12px] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-light-on-surface-variant">
                  S = Σ(wᵢ × vᵢ) / Σ(wᵢ) ={" "}
                </span>
                <strong>
                  {explainerDetails.sumC.toFixed(3)} /{" "}
                  {explainerDetails.sumW.toFixed(3)} ={" "}
                  {explainerSnapshot.score >= 0 ? "+" : ""}
                  {explainerSnapshot.score.toFixed(2)}
                </strong>
                {reproducedScore !== null && (
                  <span className="ml-2 text-positive font-semibold">
                    ✓ Reproduced: {reproducedScore >= 0 ? "+" : ""}
                    {reproducedScore.toFixed(2)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleReproduceScore}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Reproduce this score
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => exportSnapshotCsv(explainerSnapshot)}
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => exportSnapshotJson(explainerSnapshot)}
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON
                </Button>
              </div>
            </div>

            {/* Charts: Contributions & 24h Score History */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-light-outline-variant rounded-xl p-3">
                <h3 className="font-label text-[13px] font-semibold mb-2">
                  Headline contributions
                </h3>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={explainerSnapshot.contributions}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="source" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <ReferenceLine y={0} stroke="#727780" />
                      <Tooltip />
                      <Bar dataKey="contribution" fill="#00355F" radius={4} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="border border-light-outline-variant rounded-xl p-3">
                <h3 className="font-label text-[13px] font-semibold mb-2">
                  24-hour score history
                </h3>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={explainerSnapshot.history24h}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                      <YAxis domain={[-1, 1]} tick={{ fontSize: 10 }} />
                      <ReferenceLine y={0} stroke="#727780" strokeDasharray="4 4" />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#15803D"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Contributions Table + Report a wrong tag */}
            <div className="border border-light-outline-variant rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-light-surface-container-low dark:bg-dark-surface-container flex flex-wrap justify-between items-center gap-2">
                <span className="font-label text-[12px] font-semibold">
                  Per-headline contribution breakdown (keyword direction tags can be wrong)
                </span>
              </div>
              <DataTable
                headers={
                  <>
                    <th className="px-3 py-2 text-[11px] font-semibold">
                      Headline
                    </th>
                    <th className="px-3 py-2 text-[11px] font-semibold">Tag</th>
                    <th className="px-3 py-2 text-[11px] font-semibold text-right">
                      Age
                    </th>
                    <th className="px-3 py-2 text-[11px] font-semibold text-right">
                      Weight
                    </th>
                    <th className="px-3 py-2 text-[11px] font-semibold text-right">
                      Value
                    </th>
                    <th className="px-3 py-2 text-[11px] font-semibold text-right">
                      Contrib
                    </th>
                    <th className="px-3 py-2 text-[11px] font-semibold text-right">
                      Feedback
                    </th>
                  </>
                }
              >
                {explainerSnapshot.contributions.map((c, idx) => (
                  <tr key={c.headlineId ?? idx}>
                    <td className="px-3 py-2 text-[12px] max-w-[260px]">
                      {c.title}
                    </td>
                    <td className="px-3 py-2 text-[12px]">{c.directionTag}</td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] tabular-nums">
                      {Math.round(c.ageMin)}m
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] tabular-nums">
                      {c.weight.toFixed(3)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] tabular-nums">
                      {c.value >= 0 ? "+" : ""}
                      {c.value.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] font-semibold tabular-nums">
                      {c.contribution >= 0 ? "+" : ""}
                      {c.contribution.toFixed(3)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {reportingHeadlineId === c.headlineId ? (
                        <div className="inline-flex items-center gap-1">
                          <select
                            aria-label="Suggested tag"
                            value={suggestedTag}
                            onChange={(e) => setSuggestedTag(e.target.value)}
                            className="border rounded px-1.5 py-0.5 text-[11px]"
                          >
                            <option value="Hawkish">Hawkish</option>
                            <option value="Dovish">Dovish</option>
                            <option value="Beat">Beat</option>
                            <option value="Miss">Miss</option>
                            <option value="Neutral / None">None</option>
                          </select>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              if (c.headlineId) {
                                reportWrongTag(
                                  c.headlineId,
                                  c.directionTag,
                                  suggestedTag
                                );
                              }
                              setReportingHeadlineId(null);
                            }}
                          >
                            Send
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setReportingHeadlineId(c.headlineId ?? null)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                        >
                          <Flag className="w-3 h-3" />
                          Report a wrong tag
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>

            <p className="font-body text-[12px] text-light-on-surface-variant text-center">
              This describes how current headlines read. It is not a forecast. This is not financial advice.
            </p>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
