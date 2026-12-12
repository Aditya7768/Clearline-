"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EquityCurveChart } from "@/components/charts/EquityCurveChart";
import {
  Badge,
  Button,
  Card,
  ChartWrapper,
  DataTable,
  EmptyState,
  StatCard,
  Tabs,
} from "@/components/ui";
import {
  formatCountdown,
  formatDateTimeInTz,
  formatMoney,
  formatPct,
  formatR,
  formatRelativeAge,
} from "@/lib/format";
import {
  buildEquityCurve,
  calculateBreakdown,
  calculateMetrics,
} from "@/lib/metrics";
import { getLocalDayKey } from "@/lib/rules";
import { useStore } from "@/lib/store";

export default function DashboardPage() {
  const router = useRouter();
  const {
    profile,
    activeTrades,
    filteredTradesByDate,
    currentRules,
    dailyStatus,
    newsEvents,
    nowMs,
    lastNewsUpdateMs,
    isNewsStale,
    setAddTradeModalOpen,
    setAddTradeModalTab,
    setTradeFilterPreset,
    loadDemoDataset,
  } = useStore();

  const [equityUnit, setEquityUnit] = useState<"money" | "r">("money");
  const [breakdownTab, setBreakdownTab] = useState<
    "symbol" | "weekday" | "setup" | "emotion"
  >("symbol");

  // Today's trades & stats
  const todayKey = getLocalDayKey(new Date(nowMs).toISOString(), profile.timezone);
  const todaysTrades = useMemo(
    () =>
      activeTrades.filter(
        (t) => getLocalDayKey(t.openTime, profile.timezone) === todayKey
      ),
    [activeTrades, profile.timezone, todayKey]
  );

  const todayPnl = useMemo(
    () => todaysTrades.reduce((s, t) => s + (t.pnl ?? 0), 0),
    [todaysTrades]
  );
  const todayR = useMemo(
    () => todaysTrades.reduce((s, t) => s + (t.rMultiple ?? 0), 0),
    [todaysTrades]
  );
  const todayPct =
    profile.accountSize > 0 ? todayPnl / profile.accountSize : null;

  const periodMetrics = useMemo(
    () => calculateMetrics(filteredTradesByDate, profile.accountSize),
    [filteredTradesByDate, profile.accountSize]
  );

  const equityCurve = useMemo(
    () => buildEquityCurve(filteredTradesByDate, profile.timezone),
    [filteredTradesByDate, profile.timezone]
  );

  const breakdownRows = useMemo(
    () =>
      calculateBreakdown(filteredTradesByDate, breakdownTab, profile.timezone),
    [filteredTradesByDate, breakdownTab, profile.timezone]
  );

  const nextHighImpactEvent = useMemo(() => {
    return (
      [...newsEvents]
        .filter(
          (e) =>
            e.impact === "high" && new Date(e.scheduledAt).getTime() > nowMs
        )
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0] ?? null
    );
  }, [newsEvents, nowMs]);

  const lastRuleBreakTrade = useMemo(() => {
    return activeTrades.find((t) => t.brokeRules.length > 0) ?? null;
  }, [activeTrades]);

  const recent10 = activeTrades.slice(0, 10);

  // Rule checklist for "Rules today" card
  const ruleChecks = useMemo(() => {
    const todayCodes = new Set(
      todaysTrades.flatMap((t) => t.brokeRules.map((b) => b.code))
    );
    return [
      {
        label: "Max risk per trade",
        ok: !todayCodes.has("max_risk"),
        limit: currentRules.maxRiskEnabled
          ? `${currentRules.maxRiskPct.toFixed(1)}%`
          : "Off",
      },
      {
        label: "Max daily loss",
        ok: !todayCodes.has("max_daily_loss"),
        limit: currentRules.maxDailyLossEnabled
          ? `${currentRules.maxDailyLossPct.toFixed(1)}%`
          : "Off",
      },
      {
        label: "Max trades per day",
        ok: !todayCodes.has("max_trades"),
        limit: currentRules.maxTradesEnabled
          ? `${dailyStatus.tradesUsedToday} / ${currentRules.maxTradesDay}`
          : "Off",
      },
      {
        label: "Allowed session",
        ok: !todayCodes.has("outside_session"),
        limit: currentRules.allowedSessionsEnabled
          ? `${currentRules.sessionStart}–${currentRules.sessionEnd}`
          : "Off",
      },
      {
        label: "Stop loss required",
        ok: !todayCodes.has("no_stop_loss"),
        limit: currentRules.requireStop ? "On" : "Off",
      },
      {
        label: "Cool-down after loss",
        ok: !todayCodes.has("cooldown"),
        limit: currentRules.cooldownEnabled
          ? `${currentRules.cooldownMin} min`
          : "Off",
      },
    ];
  }, [todaysTrades, currentRules, dailyStatus.tradesUsedToday]);

  const passedRulesCount = ruleChecks.filter((r) => r.ok).length;

  const statusStyles =
    dailyStatus.status === "clear"
      ? {
          wrap: "bg-positive-container border-positive/25 text-on-positive-container",
          iconBg: "bg-positive text-on-positive",
          barBg: "bg-positive",
          Icon: CheckCircle2,
        }
      : dailyStatus.status === "news_window"
      ? {
          wrap: "bg-warning-container border-warning/30 text-on-warning-container",
          iconBg: "bg-warning text-on-warning",
          barBg: "bg-warning",
          Icon: AlertTriangle,
        }
      : {
          wrap: "bg-negative-container border-negative/30 text-on-negative-container",
          iconBg: "bg-negative text-on-negative",
          barBg: "bg-negative",
          Icon: ShieldAlert,
        };

  const StatusIcon = statusStyles.Icon;

  const lossBarPct = Math.min(
    100,
    Math.max(
      4,
      dailyStatus.dailyLossLimitPct > 0
        ? (dailyStatus.dailyLossUsedPct / dailyStatus.dailyLossLimitPct) * 100
        : 0
    )
  );
  const tradesBarPct = Math.min(
    100,
    Math.max(
      dailyStatus.tradesUsedToday > 0 ? 10 : 0,
      dailyStatus.maxTradesToday > 0
        ? (dailyStatus.tradesUsedToday / dailyStatus.maxTradesToday) * 100
        : 0
    )
  );

  // Empty dashboard state (ONB-3 / DSH-5)
  if (activeTrades.length === 0) {
    return (
      <AppShell title="Dashboard">
        <EmptyState
          icon={<ShieldCheck className="w-6 h-6" />}
          title="Add your first trade"
          description="Log your first trade manually, paste a statement, or import a broker CSV to see your discipline status, equity curve, and breakdowns."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  setAddTradeModalTab("manual");
                  setAddTradeModalOpen(true);
                }}
              >
                Add your first trade
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setAddTradeModalTab("csv");
                  setAddTradeModalOpen(true);
                }}
              >
                Import CSV
              </Button>
              <Button variant="ghost" onClick={loadDemoDataset}>
                Load sample trades
              </Button>
            </div>
          }
        />
      </AppShell>
    );
  }

  const maxBreakdownAbs = Math.max(
    1,
    ...breakdownRows.map((r) => Math.abs(r.totalPnl))
  );

  return (
    <AppShell title="Dashboard">
      {/* 1. Today's Status Banner (DSH-1) */}
      <section
        aria-label="Today's trading status"
        className={`w-full min-h-[88px] rounded-xl border px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${statusStyles.wrap}`}
      >
        <div className="flex items-start sm:items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${statusStyles.iconBg}`}
          >
            <StatusIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-headline text-[18px] font-semibold">
              {dailyStatus.headline}
            </h2>
            <p className="font-body text-[14px]">{dailyStatus.reason}</p>
          </div>
        </div>

        {/* Three daily limit meters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 lg:gap-6 lg:min-w-[460px]">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12px] font-semibold">
                Daily loss used
              </span>
              <span className="font-mono text-[12px] tabular-nums">
                {dailyStatus.dailyLossUsedPct.toFixed(1)}% /{" "}
                {dailyStatus.dailyLossLimitPct.toFixed(1)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
              <div
                className={`h-full rounded-full ${statusStyles.barBg}`}
                style={{ width: `${lossBarPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12px] font-semibold">
                Trades today
              </span>
              <span className="font-mono text-[12px] tabular-nums">
                {dailyStatus.tradesUsedToday} of {dailyStatus.maxTradesToday}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
              <div
                className={`h-full rounded-full ${statusStyles.barBg}`}
                style={{ width: `${tradesBarPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold">
              Last trade risk
            </span>
            <span className="font-title text-[15px] font-semibold tabular-nums">
              {dailyStatus.lastTradeRiskPct !== null
                ? `${dailyStatus.lastTradeRiskPct.toFixed(2)}%`
                : "—"}{" "}
              <span className="font-body text-[13px] font-normal">
                (Limit {dailyStatus.maxRiskPerTradePct.toFixed(1)}%)
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* 2. Live News Strip (NEWS-2) */}
      <section
        aria-label="Upcoming economic event"
        className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-5 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="warning">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            High impact
          </Badge>
          {nextHighImpactEvent ? (
            <p className="font-body text-[14px]">
              Next high-impact event:{" "}
              <strong>
                {nextHighImpactEvent.currency} {nextHighImpactEvent.event}
              </strong>{" "}
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                in
              </span>{" "}
              <span className="font-mono text-[13px] tabular-nums font-semibold">
                {formatCountdown(nextHighImpactEvent.scheduledAt, nowMs)}
              </span>
            </p>
          ) : (
            <p className="font-body text-[14px] text-light-on-surface-variant">
              No remaining high-impact releases scheduled today.
            </p>
          )}
          {isNewsStale && (
            <Badge tone="negative">
              Data may be out of date (last{" "}
              {formatRelativeAge(
                new Date(lastNewsUpdateMs).toISOString(),
                nowMs
              )}
              )
            </Badge>
          )}
        </div>
        <Link
          href="/news"
          className="font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
        >
          View calendar
        </Link>
      </section>

      {/* Small sample warning (DSH-6) */}
      {periodMetrics.smallSample && (
        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container px-4 py-2 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Based on a small sample ({periodMetrics.totalTrades} trades in this period — under 20 trades).
        </div>
      )}

      {/* 3. Four Stat Cards (DSH-2) */}
      <section
        aria-label="Key metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <StatCard
          label="Today's result"
          value={formatMoney(todayPnl, profile.currency)}
          valueTone={
            todayPnl > 0 ? "positive" : todayPnl < 0 ? "negative" : "default"
          }
          delta={todayPct !== null ? formatPct(todayPct, 2) : null}
          deltaPositive={todayPnl >= 0}
          subValue={`${formatR(todayR)} across ${todaysTrades.length} trade${todaysTrades.length === 1 ? "" : "s"}`}
          icon={
            todayPnl >= 0 ? (
              <TrendingUp className="w-4 h-4 text-positive" aria-hidden="true" />
            ) : (
              <TrendingDown
                className="w-4 h-4 text-negative"
                aria-hidden="true"
              />
            )
          }
        />

        <StatCard
          label="Win rate"
          value={formatPct(periodMetrics.winRate, 1)}
          subValue={`${periodMetrics.wins} wins · ${periodMetrics.losses} losses`}
          icon={
            <ArrowUpRight
              className="w-4 h-4 text-positive"
              aria-hidden="true"
            />
          }
        />

        <StatCard
          label="Profit factor"
          value={
            periodMetrics.profitFactor !== null
              ? periodMetrics.profitFactor.toFixed(2)
              : "—"
          }
          subValue={`Expectancy ${formatR(periodMetrics.expectancyR)}`}
          icon={
            <TrendingUp
              className="w-4 h-4 text-positive"
              aria-hidden="true"
            />
          }
        />

        <StatCard
          label="Discipline score"
          value={formatPct(periodMetrics.disciplineScore, 1)}
          subValue={`${periodMetrics.withinRulesCount} of ${periodMetrics.totalTrades} trades within rules`}
          icon={
            <ShieldCheck
              className="w-4 h-4 text-positive"
              aria-hidden="true"
            />
          }
        />
      </section>

      {/* 4. Main Row: Equity Curve (2/3) + Rules Today (1/3) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2">
          <ChartWrapper
            title="Equity curve"
            subtitle={`Cumulative net result: ${formatMoney(periodMetrics.totalPnl, profile.currency)} · Max drawdown ${periodMetrics.maxDrawdownPct !== null ? formatPct(periodMetrics.maxDrawdownPct, 1) : "—"}`}
            rightControls={
              <div
                role="group"
                aria-label="Equity unit"
                className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={equityUnit === "money"}
                  onClick={() => setEquityUnit("money")}
                  className={`px-3 py-1 rounded-sm font-label text-[12px] font-semibold cursor-pointer ${
                    equityUnit === "money"
                      ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  }`}
                >
                  Money ({profile.currency})
                </button>
                <button
                  type="button"
                  aria-pressed={equityUnit === "r"}
                  onClick={() => setEquityUnit("r")}
                  className={`px-3 py-1 rounded-sm font-label text-[12px] font-semibold cursor-pointer ${
                    equityUnit === "r"
                      ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  }`}
                >
                  R multiple
                </button>
              </div>
            }
            summaryText={`Equity summary: ${periodMetrics.closedTrades} closed trades, cumulative ${formatMoney(periodMetrics.totalPnl, profile.currency)}, average ${formatR(periodMetrics.averageR)}, max drawdown ${formatMoney(-periodMetrics.maxDrawdownMoney, profile.currency)}.`}
          >
            <EquityCurveChart
              data={equityCurve}
              unit={equityUnit}
              currency={profile.currency}
            />
          </ChartWrapper>
        </div>

        {/* Rules Today Card */}
        <Card className="flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[18px] font-semibold">
                Rules today
              </h2>
              <span
                className={`font-label text-[12px] font-semibold ${
                  passedRulesCount === ruleChecks.length
                    ? "text-positive dark:text-emerald-400"
                    : "text-negative dark:text-red-400"
                }`}
              >
                {passedRulesCount} of {ruleChecks.length} clear
              </span>
            </header>

            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {ruleChecks.map((rule) => (
                <li
                  key={rule.label}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 text-[14px]">
                    {rule.ok ? (
                      <CheckCircle2
                        className="w-4 h-4 text-positive shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="w-4 h-4 text-negative shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>{rule.label}</span>
                  </span>
                  <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {rule.limit}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <footer className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <span className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {lastRuleBreakTrade ? (
                <>
                  Last break:{" "}
                  <Link
                    href={`/trades/${lastRuleBreakTrade.id}`}
                    className="text-negative dark:text-red-400 font-semibold hover:underline"
                  >
                    {formatDateTimeInTz(
                      lastRuleBreakTrade.openTime,
                      profile.timezone
                    ).split(",")[0]}{" "}
                    · {lastRuleBreakTrade.brokeRules[0]?.label}
                  </Link>
                </>
              ) : (
                "No rule breaks recorded"
              )}
            </span>
            <Link
              href="/rules"
              className="font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0"
            >
              Edit rules
            </Link>
          </footer>
        </Card>
      </section>

      {/* 5. Breakdown Card with Tabs (DSH-4, DSH-7) */}
      <Card className="flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline text-[18px] font-semibold">
            Performance breakdown
          </h2>
          <span className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Click a group to filter trades
          </span>
        </header>

        <Tabs
          ariaLabel="Breakdown dimensions"
          activeKey={breakdownTab}
          onChange={(k) =>
            setBreakdownTab(k as "symbol" | "weekday" | "setup" | "emotion")
          }
          tabs={[
            { key: "symbol", label: "Symbol" },
            { key: "weekday", label: "Weekday" },
            { key: "setup", label: "Setup" },
            { key: "emotion", label: "Emotion" },
          ]}
        />

        {breakdownRows.length === 0 ? (
          <p className="font-body text-[14px] text-light-on-surface-variant py-4">
            No closed trades to break down for this period.
          </p>
        ) : (
          <div className="pt-2 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Clickable Horizontal Bars */}
            <div className="flex flex-col gap-3">
              {breakdownRows.map((row) => {
                const pct = Math.max(
                  6,
                  Math.round((Math.abs(row.totalPnl) / maxBreakdownAbs) * 100)
                );
                const isPos = row.totalPnl >= 0;
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => {
                      setTradeFilterPreset({
                        dimension: breakdownTab,
                        value: row.key,
                      });
                      router.push("/trades");
                    }}
                    className="text-left flex flex-col gap-1 p-1.5 -m-1.5 rounded-lg hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-[12px] font-semibold">
                        {row.label}
                      </span>
                      <span
                        className={`font-mono text-[12px] tabular-nums ${
                          isPos
                            ? "text-positive dark:text-emerald-400"
                            : "text-negative dark:text-red-400"
                        }`}
                      >
                        {formatMoney(row.totalPnl, profile.currency)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isPos ? "bg-positive" : "bg-negative"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Accessible Summary Table */}
            <div className="w-full overflow-x-auto border border-light-outline-variant dark:border-dark-outline-variant rounded-lg">
              <DataTable
                headers={
                  <>
                    <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-light-on-surface-variant">
                      Group
                    </th>
                    <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                      Trades
                    </th>
                    <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                      Win rate
                    </th>
                    <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                      Total result
                    </th>
                  </>
                }
              >
                {breakdownRows.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => {
                      setTradeFilterPreset({
                        dimension: breakdownTab,
                        value: row.key,
                      });
                      router.push("/trades");
                    }}
                    className="cursor-pointer hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high"
                  >
                    <td className="px-3 py-2.5 font-label text-[12px] font-semibold">
                      {row.label}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px] text-right tabular-nums text-light-on-surface-variant">
                      {row.trades}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px] text-right tabular-nums text-light-on-surface-variant">
                      {formatPct(row.winRate, 1)}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-mono text-[12px] text-right tabular-nums ${
                        row.totalPnl >= 0
                          ? "text-positive dark:text-emerald-400"
                          : "text-negative dark:text-red-400"
                      }`}
                    >
                      {formatMoney(row.totalPnl, profile.currency)}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>
          </div>
        )}
      </Card>

      {/* 6. Recent Trades (last 10) */}
      <Card noPadding className="overflow-hidden">
        <header className="px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
          <h2 className="font-headline text-[18px] font-semibold">
            Recent trades
          </h2>
          <Link
            href="/trades"
            className="font-label text-[14px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
          >
            View all trades
          </Link>
        </header>

        <DataTable
          headers={
            <>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Date
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Symbol
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Direction
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                Lots
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                Risk
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                Result
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                R multiple
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                Rule status
              </th>
            </>
          }
        >
          {recent10.map((t) => {
            const broken = t.brokeRules.length > 0;
            return (
              <tr
                key={t.id}
                onClick={() => router.push(`/trades/${t.id}`)}
                className="cursor-pointer hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors"
              >
                <td className="px-4 py-3 whitespace-nowrap font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {formatDateTimeInTz(t.openTime, profile.timezone)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap font-label text-[14px] font-semibold">
                  {t.symbol}
                </td>
                <td
                  className={`px-4 py-3 whitespace-nowrap font-label text-[12px] font-semibold ${
                    t.direction === "Buy"
                      ? "text-positive dark:text-emerald-400"
                      : "text-negative dark:text-red-400"
                  }`}
                >
                  {t.direction}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] tabular-nums">
                  {t.lots.toFixed(2)}
                </td>
                <td
                  className={`px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] tabular-nums ${
                    t.brokeRules.some((b) => b.code === "max_risk")
                      ? "text-negative font-semibold"
                      : ""
                  }`}
                >
                  {t.riskPct !== null ? `${t.riskPct.toFixed(2)}%` : "—"}
                </td>
                <td
                  className={`px-4 py-3 whitespace-nowrap text-right font-body text-[14px] tabular-nums ${
                    (t.pnl ?? 0) > 0
                      ? "text-positive dark:text-emerald-400"
                      : (t.pnl ?? 0) < 0
                      ? "text-negative dark:text-red-400"
                      : ""
                  }`}
                >
                  {t.pnl !== null
                    ? formatMoney(t.pnl, profile.currency)
                    : "Open"}
                </td>
                <td
                  className={`px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] tabular-nums ${
                    (t.rMultiple ?? 0) > 0
                      ? "text-positive dark:text-emerald-400"
                      : (t.rMultiple ?? 0) < 0
                      ? "text-negative dark:text-red-400"
                      : ""
                  }`}
                >
                  {formatR(t.rMultiple)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {broken ? (
                    <Badge tone="negative">
                      {t.brokeRules[0].label}
                      {t.brokeRules.length > 1
                        ? ` +${t.brokeRules.length - 1}`
                        : ""}
                    </Badge>
                  ) : (
                    <Badge tone="positive">Within rules</Badge>
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
      </Card>
    </AppShell>
  );
}
