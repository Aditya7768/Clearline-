"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Search, ShieldAlert, Star, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TradingChart } from "@/components/charts/TradingChart";
import {
  checkBrokerSafetyLimits,
  isTicketAlreadyRecorded,
} from "@/lib/broker-execution";
import { getCurrencySymbol } from "@/lib/format";
import { createPriceAdapter } from "@/lib/price-adapter";
import { evaluateTradeRules } from "@/lib/rules";
import { useStore } from "@/lib/store";
import {
  calculateLotsFromRisk,
  calculateMarginUsed,
  calculatePnl,
  calculateRiskMoney,
  calculateRiskPct,
  checkSlTpHit,
  getFallbackSymbolSpec,
  getFillPrice,
} from "@/lib/trading-math";
import type {
  CandleBar,
  OrderAuditEntry,
  PendingOrder,
  PendingOrderType,
  PriceSourceType,
  RuleBreak,
  SymbolSpec,
  TickQuote,
  Timeframe,
  TradingConsoleSettings,
  TradingMode,
  TradingPosition,
} from "@/lib/types";

const CONSOLE_STORAGE_KEY = "clearline_trading_console_v1";

const DEFAULT_SETTINGS: TradingConsoleSettings = {
  mode: "paper",
  killSwitchActive: false,
  brokerRiskAcknowledged: false,
  brokerLiveConfirmed: false,
  maxOpenPositions: 5,
  maxLotsPerOrder: 5,
  favouriteSymbols: ["EURUSD", "XAUUSD", "GBPUSD", "USDJPY"],
};

export default function TradingPage() {
  const {
    darkMode,
    profile,
    activeTrades,
    currentRule,
    dailyStatus,
    brokerConnections,
    saveManualTrade,
    pushToast,
  } = useStore();

  const currencySymbol = getCurrencySymbol(profile.currency);
  const priceSource: PriceSourceType =
    (process.env.NEXT_PUBLIC_PRICE_SOURCE as PriceSourceType) || "simulated";
  const adapter = useMemo(() => createPriceAdapter(priceSource), [priceSource]);

  const [settings, setSettings] = useState<TradingConsoleSettings>(DEFAULT_SETTINGS);
  const [symbols, setSymbols] = useState<SymbolSpec[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState("EURUSD");
  const [symbolSearch, setSymbolSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<string>("All");
  const [timeframe, setTimeframe] = useState<Timeframe>("15m");
  const [candles, setCandles] = useState<CandleBar[]>([]);
  const [chartLoading, setChartLoading] = useState(true);
  const [chartError, setChartError] = useState<string | null>(null);
  const [quote, setQuote] = useState<TickQuote | null>(null);

  // Order form state
  const [orderCategory, setOrderCategory] = useState<"market" | "pending">("market");
  const [pendingType, setPendingType] = useState<PendingOrderType>("BUY_LIMIT");
  const [triggerPrice, setTriggerPrice] = useState("");
  const [lots, setLots] = useState("0.10");
  const [slInput, setSlInput] = useState("");
  const [tpInput, setTpInput] = useState("");
  const [slTpUnit, setSlTpUnit] = useState<"price" | "pips">("price");
  const [desiredRiskPct, setDesiredRiskPct] = useState("1.0");

  // Positions, pending orders, audit log
  const [positions, setPositions] = useState<TradingPosition[]>([]);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [auditLog, setAuditLog] = useState<OrderAuditEntry[]>([]);
  const [bottomTab, setBottomTab] = useState<"positions" | "orders" | "history">(
    "positions"
  );

  // Broker unlock modal
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockAck, setUnlockAck] = useState(false);
  const [unlockLiveText, setUnlockLiveText] = useState("");

  // Pre-order confirmation & rule warning modal
  const [pendingSubmit, setPendingSubmit] = useState<{
    side: "BUY" | "SELL";
    ruleBreaks: RuleBreak[];
    confirmStep: 1 | 2;
  } | null>(null);

  // Load persisted console state
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONSOLE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          settings?: TradingConsoleSettings;
          positions?: TradingPosition[];
          pendingOrders?: PendingOrder[];
          auditLog?: OrderAuditEntry[];
        };
        if (parsed.settings) setSettings(parsed.settings);
        if (parsed.positions) setPositions(parsed.positions);
        if (parsed.pendingOrders) setPendingOrders(parsed.pendingOrders);
        if (parsed.auditLog) setAuditLog(parsed.auditLog);
      }
    } catch {
      // ignore corrupt storage
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        CONSOLE_STORAGE_KEY,
        JSON.stringify({ settings, positions, pendingOrders, auditLog })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [settings, positions, pendingOrders, auditLog]);

  // Load symbols
  useEffect(() => {
    adapter
      .getSymbols()
      .then((list) => {
        setSymbols(list);
      })
      .catch(() => {
        setSymbols([getFallbackSymbolSpec("EURUSD"), getFallbackSymbolSpec("XAUUSD")]);
      });
  }, [adapter]);

  const activeSpec = useMemo(
    () =>
      symbols.find((s) => s.symbol === selectedSymbol) ??
      getFallbackSymbolSpec(selectedSymbol),
    [symbols, selectedSymbol]
  );

  // Load candles
  useEffect(() => {
    let cancelled = false;
    setChartLoading(true);
    setChartError(null);
    adapter
      .getCandles(selectedSymbol, timeframe, 180)
      .then((bars) => {
        if (!cancelled) {
          setCandles(bars);
          setChartLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setChartError(err instanceof Error ? err.message : "Failed to load chart");
          setChartLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [adapter, selectedSymbol, timeframe]);

  const closePositionInternal = useCallback(
    (pos: TradingPosition, exitPrice: number, reason: string) => {
      const spec =
        symbols.find((s) => s.symbol === pos.symbol) ??
        getFallbackSymbolSpec(pos.symbol);
      const pnl = calculatePnl(pos.side, pos.entryPrice, exitPrice, pos.lots, spec);
      const closedAt = new Date().toISOString();

      setPositions((prev) =>
        prev.map((p) =>
          p.id === pos.id
            ? { ...p, status: "closed", closedAt, exitPrice, realizedPnl: pnl }
            : p
        )
      );

      if (!isTicketAlreadyRecorded(activeTrades, pos.ticket)) {
        saveManualTrade({
          symbol: pos.symbol,
          direction: pos.side === "BUY" ? "Buy" : "Sell",
          openTime: pos.openedAt,
          closeTime: closedAt,
          entry: pos.entryPrice,
          exit: exitPrice,
          stopLoss: pos.stopLoss,
          takeProfit: pos.takeProfit,
          lots: pos.lots,
          fees: 0,
          pnl,
          setupTag: "Console",
          emotionTag: "Focused",
          followedPlan: true,
          notes: `Closed via Trading Window (${reason})`,
          entryMethod: pos.mode === "paper" ? "console_paper" : "console_broker",
          sourceRef: pos.ticket,
        });
      }
    },
    [symbols, activeTrades, saveManualTrade]
  );

  // Subscribe ticks & auto-close paper positions on SL/TP
  useEffect(() => {
    const unsub = adapter.subscribeTicks(selectedSymbol, (tick) => {
      setQuote(tick);
      setPositions((prev) => {
        const toClose: Array<{ pos: TradingPosition; exitPrice: number; hit: string }> =
          [];
        prev.forEach((p) => {
          if (p.mode === "paper" && p.status === "open" && p.symbol === tick.symbol) {
            const hit = checkSlTpHit(p.side, tick.bid, tick.ask, p.stopLoss, p.takeProfit);
            if (hit) {
              toClose.push({ pos: p, exitPrice: hit.exitPrice, hit: hit.hit });
            }
          }
        });
        if (toClose.length > 0) {
          setTimeout(() => {
            toClose.forEach(({ pos, exitPrice, hit }) => {
              closePositionInternal(pos, exitPrice, `${hit} hit`);
              pushToast({
                variant: hit === "TP" ? "success" : "warning",
                title: `${pos.symbol} ${hit} hit`,
                description: `Paper position closed at ${exitPrice}`,
              });
            });
          }, 0);
        }
        return prev;
      });
    });
    return unsub;
  }, [adapter, selectedSymbol, closePositionInternal, pushToast]);

  const connectedBroker = brokerConnections.find((b) => b.status === "connected");
  const isBrokerUnlocked =
    Boolean(connectedBroker) &&
    settings.brokerRiskAcknowledged &&
    settings.brokerLiveConfirmed;
  const isDemoBroker =
    connectedBroker?.accountLogin?.toLowerCase().includes("demo") ?? true;

  const handleModeSwitch = (target: TradingMode) => {
    if (target === "broker" && !isBrokerUnlocked) {
      setShowUnlockModal(true);
      return;
    }
    setSettings((s) => ({ ...s, mode: target }));
  };

  const confirmBrokerUnlock = () => {
    if (!connectedBroker) {
      pushToast({
        variant: "error",
        title: "No broker connected",
        description: "Connect an MT4/MT5 account in Settings first.",
      });
      return;
    }
    if (!unlockAck || unlockLiveText.trim().toUpperCase() !== "LIVE") {
      return;
    }
    setSettings((s) => ({
      ...s,
      mode: "broker",
      brokerRiskAcknowledged: true,
      brokerLiveConfirmed: true,
    }));
    setShowUnlockModal(false);
    setUnlockLiveText("");
  };

  // Resolve SL/TP prices
  const resolveSlTp = (side: "BUY" | "SELL", entry: number) => {
    const slNum = Number(slInput);
    const tpNum = Number(tpInput);
    let sl: number | null = null;
    let tp: number | null = null;

    if (slInput && Number.isFinite(slNum) && slNum > 0) {
      sl =
        slTpUnit === "price"
          ? slNum
          : Number(
              (
                entry +
                (side === "BUY" ? -1 : 1) * slNum * activeSpec.pipSize
              ).toFixed(activeSpec.digits)
            );
    }
    if (tpInput && Number.isFinite(tpNum) && tpNum > 0) {
      tp =
        slTpUnit === "price"
          ? tpNum
          : Number(
              (
                entry +
                (side === "BUY" ? 1 : -1) * tpNum * activeSpec.pipSize
              ).toFixed(activeSpec.digits)
            );
    }
    return { sl, tp };
  };

  const parsedLots = Number(lots) || 0;
  const previewSide: "BUY" | "SELL" = "BUY";
  const previewEntry = quote ? getFillPrice(previewSide, quote.bid, quote.ask) : 0;
  const { sl: previewSl } = resolveSlTp(previewSide, previewEntry);
  const previewRiskMoney = calculateRiskMoney(
    previewSide,
    previewEntry,
    previewSl,
    parsedLots,
    activeSpec
  );
  const previewRiskPct = calculateRiskPct(previewRiskMoney, profile.accountSize);

  const handleCalcLotsFromRisk = () => {
    if (!quote || !previewSl) {
      pushToast({
        variant: "warning",
        title: "Enter a Stop Loss first",
        description: "Stop Loss is required to calculate lots from risk %.",
      });
      return;
    }
    const calculated = calculateLotsFromRisk(
      profile.accountSize,
      Number(desiredRiskPct) || 1,
      previewEntry,
      previewSl,
      activeSpec
    );
    setLots(calculated.toFixed(2));
  };

  const openPositions = positions.filter((p) => p.status === "open");
  const floatingPnlTotal = openPositions.reduce((sum, p) => {
    if (!quote || p.symbol !== quote.symbol) return sum;
    const exit = p.side === "BUY" ? quote.bid : quote.ask;
    return sum + calculatePnl(p.side, p.entryPrice, exit, p.lots, activeSpec);
  }, 0);
  const usedMargin = openPositions.reduce((sum, p) => sum + p.marginUsed, 0);
  const usedRiskPct = openPositions.reduce((sum, p) => sum + p.riskPct, 0);
  const equity = profile.accountSize + floatingPnlTotal;

  const initiateOrder = (side: "BUY" | "SELL") => {
    if (!quote) return;

    if (settings.mode === "broker") {
      if (dailyStatus.status === "stop_for_today") {
        pushToast({
          variant: "error",
          title: "Trading halted for today",
          description: "Daily loss limit reached. New broker orders are blocked until tomorrow.",
        });
        return;
      }
      const safetyErr = checkBrokerSafetyLimits({
        killSwitchActive: settings.killSwitchActive,
        dailyLossReached: dailyStatus.status === "stop_for_today",
        openPositionsCount: openPositions.length,
        maxOpenPositions: settings.maxOpenPositions,
        lots: parsedLots,
        maxLotsPerOrder: settings.maxLotsPerOrder,
      });
      if (safetyErr) {
        pushToast({ variant: "error", title: "Order blocked", description: safetyErr });
        return;
      }
    }

    const entry =
      orderCategory === "market"
        ? getFillPrice(side, quote.bid, quote.ask)
        : Number(triggerPrice) || getFillPrice(side, quote.bid, quote.ask);
    const { sl, tp } = resolveSlTp(side, entry);
    const nowIso = new Date().toISOString();

    const evalResult = evaluateTradeRules({
      trade: {
        symbol: selectedSymbol,
        direction: side === "BUY" ? "Buy" : "Sell",
        openTime: nowIso,
        closeTime: nowIso,
        entryPrice: entry,
        exitPrice: entry,
        stopLoss: sl,
        takeProfit: tp,
        lots: parsedLots,
        pnl: 0,
      },
      rule: currentRule,
      accountSize: profile.accountSize,
      timezone: profile.timezone,
      priorTrades: activeTrades,
      newsEvents: [],
    });

    if (
      evalResult.brokeRules.length > 0 ||
      dailyStatus.status === "stop_for_today" ||
      settings.mode === "broker"
    ) {
      setPendingSubmit({
        side,
        ruleBreaks: evalResult.brokeRules,
        confirmStep: 1,
      });
      return;
    }

    executeOrderNow(side);
  };

  const executeOrderNow = async (side: "BUY" | "SELL") => {
    if (!quote) return;
    const entry =
      orderCategory === "market"
        ? getFillPrice(side, quote.bid, quote.ask)
        : Number(triggerPrice) || getFillPrice(side, quote.bid, quote.ask);
    const { sl, tp } = resolveSlTp(side, entry);
    const riskMoney = calculateRiskMoney(side, entry, sl, parsedLots, activeSpec);
    const riskPct = calculateRiskPct(riskMoney, profile.accountSize);
    const idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (settings.mode === "broker") {
      try {
        const res = await fetch("/api/trading/order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: connectedBroker?.id,
            order: {
              idempotencyKey,
              symbol: selectedSymbol,
              actionType:
                orderCategory === "market"
                  ? side === "BUY"
                    ? "ORDER_TYPE_BUY"
                    : "ORDER_TYPE_SELL"
                  : `ORDER_TYPE_${pendingType}`,
              volume: parsedLots,
              openPrice: orderCategory === "pending" ? entry : undefined,
              stopLoss: sl,
              takeProfit: tp,
            },
            safety: {
              killSwitchActive: settings.killSwitchActive,
              dailyLossReached: dailyStatus.status === "stop_for_today",
              openPositionsCount: openPositions.length,
              maxOpenPositions: settings.maxOpenPositions,
              lots: parsedLots,
              maxLotsPerOrder: settings.maxLotsPerOrder,
            },
          }),
        });
        const data = (await res.json()) as { ok: boolean; ticket?: string; error?: string };
        if (!data.ok) {
          pushToast({
            variant: "error",
            title: "Broker rejected order",
            description: data.error || "Unknown broker error",
          });
          return;
        }
        const newPos: TradingPosition = {
          id: `pos-${Date.now()}`,
          mode: "broker",
          ticket: data.ticket || `BRK-${Date.now()}`,
          symbol: selectedSymbol,
          side,
          lots: parsedLots,
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          marginUsed: calculateMarginUsed(parsedLots, entry, activeSpec),
          riskMoney,
          riskPct,
          openedAt: new Date().toISOString(),
          status: "open",
        };
        setPositions((prev) => [newPos, ...prev]);
        pushToast({
          variant: "success",
          title: "Broker order placed",
          description: `${side} ${parsedLots} ${selectedSymbol} (${newPos.ticket})`,
        });
      } catch (err) {
        pushToast({
          variant: "error",
          title: "Order failed",
          description: err instanceof Error ? err.message : "Network error",
        });
      }
      return;
    }

    // Paper mode
    if (orderCategory === "market") {
      const newPos: TradingPosition = {
        id: `pos-${Date.now()}`,
        mode: "paper",
        ticket: `PPR-${Date.now()}`,
        symbol: selectedSymbol,
        side,
        lots: parsedLots,
        entryPrice: entry,
        stopLoss: sl,
        takeProfit: tp,
        marginUsed: calculateMarginUsed(parsedLots, entry, activeSpec),
        riskMoney,
        riskPct,
        openedAt: new Date().toISOString(),
        status: "open",
      };
      setPositions((prev) => [newPos, ...prev]);
      pushToast({
        variant: "success",
        title: "Paper order filled",
        description: `${side} ${parsedLots} ${selectedSymbol} @ ${entry.toFixed(activeSpec.digits)}`,
      });
    } else {
      const newOrd: PendingOrder = {
        id: `ord-${Date.now()}`,
        mode: "paper",
        ticket: `ORD-${Date.now()}`,
        symbol: selectedSymbol,
        orderType: pendingType,
        lots: parsedLots,
        triggerPrice: entry,
        stopLoss: sl,
        takeProfit: tp,
        expiresAt: null,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      setPendingOrders((prev) => [newOrd, ...prev]);
      pushToast({
        variant: "success",
        title: "Pending order placed",
        description: `${pendingType} ${parsedLots} ${selectedSymbol} @ ${entry}`,
      });
    }
  };

  const filteredSymbols = useMemo(() => {
    return symbols.filter((s) => {
      const matchesGroup = selectedGroup === "All" || s.group === selectedGroup;
      const matchesSearch =
        !symbolSearch ||
        s.symbol.toLowerCase().includes(symbolSearch.toLowerCase()) ||
        s.description.toLowerCase().includes(symbolSearch.toLowerCase());
      return matchesGroup && matchesSearch;
    });
  }, [symbols, selectedGroup, symbolSearch]);

  const toggleFavourite = (sym: string) => {
    setSettings((s) => ({
      ...s,
      favouriteSymbols: s.favouriteSymbols.includes(sym)
        ? s.favouriteSymbols.filter((x) => x !== sym)
        : [...s.favouriteSymbols, sym],
    }));
  };

  return (
    <AppShell title="Trading Window">
      <div className="space-y-4">
        {/* Top Mode & Account Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
              <button
                type="button"
                onClick={() => handleModeSwitch("paper")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  settings.mode === "paper"
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Paper
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("broker")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  settings.mode === "broker"
                    ? "bg-red-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Broker
              </button>
            </div>

            {settings.mode === "paper" ? (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Paper trading, no real money.
              </span>
            ) : (
              <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white">
                {isDemoBroker ? "DEMO account" : "LIVE: real money"}
              </span>
            )}

            {settings.mode === "broker" && (
              <button
                type="button"
                onClick={() =>
                  setSettings((s) => ({
                    ...s,
                    killSwitchActive: !s.killSwitchActive,
                  }))
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  settings.killSwitchActive
                    ? "bg-amber-500 text-slate-950"
                    : "bg-red-700 text-white hover:bg-red-800"
                }`}
              >
                <ShieldAlert className="h-4 w-4" />
                {settings.killSwitchActive ? "KILL SWITCH ON (Re-enable)" : "KILL SWITCH"}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <div>
              <span className="text-slate-500">Balance: </span>
              <span className="font-semibold">
                {currencySymbol}
                {profile.accountSize.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Equity: </span>
              <span className="font-semibold">
                {currencySymbol}
                {equity.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Margin: </span>
              <span className="font-semibold">
                {currencySymbol}
                {usedMargin.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Used Risk: </span>
              <span className="font-semibold">{usedRiskPct.toFixed(2)}%</span>
            </div>
          </div>
        </div>

        {/* Main 70/30 Desktop Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-10">
          {/* Chart (70%) */}
          <div className="lg:col-span-7">
            <TradingChart
              symbol={selectedSymbol}
              spec={activeSpec}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              candles={candles}
              quote={quote}
              positions={positions}
              orders={pendingOrders}
              loading={chartLoading}
              error={chartError}
              darkMode={darkMode}
            />
          </div>

          {/* Order Panel (30%) */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-3">
            {/* Symbol Search & Favourites */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={symbolSearch}
                  onChange={(e) => setSymbolSearch(e.target.value)}
                  placeholder="Search symbols..."
                  className="w-full rounded-lg border border-slate-200 bg-transparent py-1.5 pl-8 pr-3 text-sm dark:border-slate-700"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {settings.favouriteSymbols.map((fav) => (
                  <button
                    key={fav}
                    type="button"
                    onClick={() => setSelectedSymbol(fav)}
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      selectedSymbol === fav
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {fav}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Symbol group"
                  value={selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value)}
                  className="rounded border border-slate-200 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                >
                  {["All", "Majors", "Minors", "Exotics", "Metals", "Indices", "Crypto", "Commodities"].map(
                    (g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    )
                  )}
                </select>
                <select
                  aria-label="Select symbol"
                  value={selectedSymbol}
                  onChange={(e) => setSelectedSymbol(e.target.value)}
                  className="flex-1 rounded border border-slate-200 bg-transparent px-2 py-1 text-xs font-semibold dark:border-slate-700"
                >
                  {filteredSymbols.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} — {s.description}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Toggle favourite"
                  onClick={() => toggleFavourite(selectedSymbol)}
                  className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Star
                    className={`h-4 w-4 ${
                      settings.favouriteSymbols.includes(selectedSymbol)
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-400"
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Bid / Ask / Spread */}
            <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center text-xs tabular-nums dark:bg-slate-800/60">
              <div>
                <div className="text-slate-500">Bid</div>
                <div className="font-bold text-red-600">
                  {quote ? quote.bid.toFixed(activeSpec.digits) : "—"}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Spread</div>
                <div className="font-semibold">
                  {quote ? (quote.spread / activeSpec.pipSize).toFixed(1) : "—"} pips
                </div>
              </div>
              <div>
                <div className="text-slate-500">Ask</div>
                <div className="font-bold text-emerald-600">
                  {quote ? quote.ask.toFixed(activeSpec.digits) : "—"}
                </div>
              </div>
            </div>

            {/* Market vs Pending */}
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-700">
              <button
                type="button"
                onClick={() => setOrderCategory("market")}
                className={`rounded py-1 font-semibold ${
                  orderCategory === "market"
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Market
              </button>
              <button
                type="button"
                onClick={() => setOrderCategory("pending")}
                className={`rounded py-1 font-semibold ${
                  orderCategory === "pending"
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Pending
              </button>
            </div>

            {orderCategory === "pending" && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={pendingType}
                  onChange={(e) => setPendingType(e.target.value as PendingOrderType)}
                  className="rounded border border-slate-200 bg-transparent px-2 py-1.5 text-xs dark:border-slate-700"
                >
                  <option value="BUY_LIMIT">Buy Limit</option>
                  <option value="SELL_LIMIT">Sell Limit</option>
                  <option value="BUY_STOP">Buy Stop</option>
                  <option value="SELL_STOP">Sell Stop</option>
                </select>
                <input
                  type="number"
                  step="any"
                  value={triggerPrice}
                  onChange={(e) => setTriggerPrice(e.target.value)}
                  placeholder="Trigger price"
                  className="rounded border border-slate-200 bg-transparent px-2 py-1.5 text-xs dark:border-slate-700"
                />
              </div>
            )}

            {/* Lots + Risk % Helper */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Lots
                </label>
                <input
                  type="number"
                  step={activeSpec.lotStep}
                  min={activeSpec.minLot}
                  max={activeSpec.maxLot}
                  value={lots}
                  onChange={(e) => setLots(e.target.value)}
                  className="w-28 rounded border border-slate-200 bg-transparent px-2 py-1 text-right text-sm font-semibold tabular-nums dark:border-slate-700"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="0.25"
                    value={desiredRiskPct}
                    onChange={(e) => setDesiredRiskPct(e.target.value)}
                    className="w-16 rounded border border-slate-200 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  />
                  <span className="text-xs text-slate-500">% risk</span>
                </div>
                <button
                  type="button"
                  onClick={handleCalcLotsFromRisk}
                  className="rounded border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Calc lots from risk %
                </button>
              </div>
            </div>

            {/* SL / TP */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  SL / TP ({slTpUnit})
                </span>
                <button
                  type="button"
                  onClick={() => setSlTpUnit((u) => (u === "price" ? "pips" : "price"))}
                  className="text-blue-600 hover:underline"
                >
                  Switch to {slTpUnit === "price" ? "pips" : "price"}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={slInput}
                  onChange={(e) => setSlInput(e.target.value)}
                  placeholder={`Stop Loss (${slTpUnit})`}
                  className="rounded border border-slate-200 bg-transparent px-2 py-1.5 text-xs dark:border-slate-700"
                />
                <input
                  type="number"
                  step="any"
                  value={tpInput}
                  onChange={(e) => setTpInput(e.target.value)}
                  placeholder={`Take Profit (${slTpUnit})`}
                  className="rounded border border-slate-200 bg-transparent px-2 py-1.5 text-xs dark:border-slate-700"
                />
              </div>
            </div>

            {/* Live Risk Readout */}
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs tabular-nums dark:bg-slate-800/60">
              <span className="text-slate-500">Estimated Risk:</span>
              <span className="font-semibold">
                {currencySymbol}
                {previewRiskMoney.toFixed(2)} ({previewRiskPct.toFixed(2)}%)
              </span>
            </div>

            {/* BUY / SELL Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => initiateOrder("BUY")}
                className="rounded-lg bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700"
              >
                BUY {quote ? quote.ask.toFixed(activeSpec.digits) : ""}
              </button>
              <button
                type="button"
                onClick={() => initiateOrder("SELL")}
                className="rounded-lg bg-red-600 py-3 text-sm font-bold text-white hover:bg-red-700"
              >
                SELL {quote ? quote.bid.toFixed(activeSpec.digits) : ""}
              </button>
            </div>

            <p className="text-[11px] text-slate-500">
              {settings.mode === "paper"
                ? "Simulated trading for practice. Not financial advice."
                : "Leveraged trading can lose more than you invest. Past results do not show future results. Not financial advice."}
            </p>
          </div>
        </div>

        {/* Bottom Positions / Orders / History Tabs */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-800">
            <div className="flex gap-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setBottomTab("positions")}
                className={`pb-1 ${
                  bottomTab === "positions"
                    ? "border-b-2 border-slate-900 text-slate-900 dark:border-white dark:text-white"
                    : "text-slate-500"
                }`}
              >
                Open Positions ({openPositions.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab("orders")}
                className={`pb-1 ${
                  bottomTab === "orders"
                    ? "border-b-2 border-slate-900 text-slate-900 dark:border-white dark:text-white"
                    : "text-slate-500"
                }`}
              >
                Pending Orders ({pendingOrders.filter((o) => o.status === "pending").length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab("history")}
                className={`pb-1 ${
                  bottomTab === "history"
                    ? "border-b-2 border-slate-900 text-slate-900 dark:border-white dark:text-white"
                    : "text-slate-500"
                }`}
              >
                Today&apos;s History ({positions.filter((p) => p.status === "closed").length})
              </button>
            </div>

            {openPositions.length > 0 && bottomTab === "positions" && (
              <button
                type="button"
                onClick={() => {
                  openPositions.forEach((pos) => {
                    const exit =
                      quote && pos.symbol === quote.symbol
                        ? pos.side === "BUY"
                          ? quote.bid
                          : quote.ask
                        : pos.entryPrice;
                    closePositionInternal(pos, exit, "Close all");
                  });
                }}
                className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
              >
                Close All
              </button>
            )}
          </div>

          <div className="overflow-x-auto p-3 text-xs">
            {bottomTab === "positions" && (
              <table className="w-full text-left tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <th className="py-2">Symbol</th>
                    <th>Side</th>
                    <th>Lots</th>
                    <th>Entry</th>
                    <th>SL / TP</th>
                    <th>Floating PnL</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {openPositions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No open positions.
                      </td>
                    </tr>
                  ) : (
                    openPositions.map((pos) => {
                      const exit =
                        quote && pos.symbol === quote.symbol
                          ? pos.side === "BUY"
                            ? quote.bid
                            : quote.ask
                          : pos.entryPrice;
                      const pnl = calculatePnl(
                        pos.side,
                        pos.entryPrice,
                        exit,
                        pos.lots,
                        activeSpec
                      );
                      return (
                        <tr key={pos.id} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-2 font-semibold">{pos.symbol}</td>
                          <td className={pos.side === "BUY" ? "text-emerald-600" : "text-red-600"}>
                            {pos.side}
                          </td>
                          <td>{pos.lots}</td>
                          <td>{pos.entryPrice.toFixed(activeSpec.digits)}</td>
                          <td>
                            {pos.stopLoss ?? "—"} / {pos.takeProfit ?? "—"}
                          </td>
                          <td className={pnl >= 0 ? "text-emerald-600 font-semibold" : "text-red-600 font-semibold"}>
                            {currencySymbol}
                            {pnl.toFixed(2)}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => closePositionInternal(pos, exit, "Manual close")}
                              className="rounded bg-slate-900 px-2 py-1 text-white dark:bg-slate-100 dark:text-slate-900"
                            >
                              Close
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {bottomTab === "orders" && (
              <div className="py-4 text-center text-slate-500">
                {pendingOrders.filter((o) => o.status === "pending").length === 0
                  ? "No pending orders."
                  : `${pendingOrders.filter((o) => o.status === "pending").length} pending order(s) active.`}
              </div>
            )}

            {bottomTab === "history" && (
              <div className="py-4 text-center text-slate-500">
                {positions.filter((p) => p.status === "closed").length === 0
                  ? "No closed trades today."
                  : `${positions.filter((p) => p.status === "closed").length} closed trade(s) recorded to Journal & Trades.`}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Broker Unlock Modal */}
      {showUnlockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-base font-bold">Unlock Broker Mode</h3>
              <button type="button" onClick={() => setShowUnlockModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">
              Broker mode sends real orders to your connected MT4/MT5 account via MetaApi.
              We recommend testing on a DEMO account first.
            </p>
            <label className="mb-3 flex items-start gap-2 text-xs">
              <input
                type="checkbox"
                checked={unlockAck}
                onChange={(e) => setUnlockAck(e.target.checked)}
              />
              <span>
                I understand that leveraged trading carries high risk and orders placed here
                execute on my connected broker account.
              </span>
            </label>
            <input
              type="text"
              value={unlockLiveText}
              onChange={(e) => setUnlockLiveText(e.target.value)}
              placeholder='Type "LIVE" to confirm'
              className="mb-4 w-full rounded border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUnlockModal(false)}
                className="rounded border px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmBrokerUnlock}
                disabled={!unlockAck || unlockLiveText.trim().toUpperCase() !== "LIVE"}
                className="rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                Unlock Broker Mode
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pre-order Rule Warning / Confirmation Modal */}
      {pendingSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="mb-2 flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-base font-bold">
                {pendingSubmit.ruleBreaks.length > 0
                  ? "Rule Warning"
                  : "Confirm Broker Order"}
              </h3>
            </div>
            {pendingSubmit.ruleBreaks.length > 0 && (
              <ul className="mb-3 space-y-1 text-xs text-red-600">
                {pendingSubmit.ruleBreaks.map((rb) => (
                  <li key={rb.code}>• {rb.reason}</li>
                ))}
              </ul>
            )}
            <p className="mb-4 text-xs text-slate-600 dark:text-slate-300">
              {pendingSubmit.side} {parsedLots} {selectedSymbol} · Risk: {currencySymbol}
              {previewRiskMoney.toFixed(2)} ({previewRiskPct.toFixed(2)}%)
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSubmit(null)}
                className="rounded border px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    dailyStatus.status === "stop_for_today" &&
                    settings.mode === "paper" &&
                    pendingSubmit.confirmStep === 1
                  ) {
                    setPendingSubmit({ ...pendingSubmit, confirmStep: 2 });
                    return;
                  }
                  const side = pendingSubmit.side;
                  setPendingSubmit(null);
                  executeOrderNow(side);
                }}
                className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
              >
                {dailyStatus.status === "stop_for_today" &&
                settings.mode === "paper" &&
                pendingSubmit.confirmStep === 1
                  ? "Confirm Again (Stop Status)"
                  : "Place anyway"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
