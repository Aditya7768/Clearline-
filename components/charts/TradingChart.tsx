"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";
import type {
  CandleBar,
  PendingOrder,
  SymbolSpec,
  TickQuote,
  Timeframe,
  TradingPosition,
} from "@/lib/types";

interface TradingChartProps {
  symbol: string;
  spec: SymbolSpec;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  candles: CandleBar[];
  quote: TickQuote | null;
  positions: TradingPosition[];
  orders: PendingOrder[];
  loading: boolean;
  error: string | null;
  darkMode: boolean;
}

const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "30m", "1h", "4h", "1D", "1W"];

export function TradingChart({
  symbol,
  spec,
  timeframe,
  onTimeframeChange,
  candles,
  quote,
  positions,
  orders,
  loading,
  error,
  darkMode,
}: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const maSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  const [showMA, setShowMA] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [ohlc, setOhlc] = useState<{
    open: number;
    high: number;
    low: number;
    close: number;
  } | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: {
          type: ColorType.Solid,
          color: darkMode ? "#0f172a" : "#ffffff",
        },
        textColor: darkMode ? "#cbd5e1" : "#334155",
      },
      grid: {
        vertLines: { color: darkMode ? "#1e293b" : "#f1f5f9" },
        horzLines: { color: darkMode ? "#1e293b" : "#f1f5f9" },
      },
      crosshair: { mode: 1 },
      rightPriceScale: {
        borderColor: darkMode ? "#334155" : "#cbd5e1",
      },
      timeScale: {
        borderColor: darkMode ? "#334155" : "#cbd5e1",
        timeVisible: true,
        secondsVisible: false,
      },
      autoSize: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#16a34a",
      downColor: "#dc2626",
      borderVisible: false,
      wickUpColor: "#16a34a",
      wickDownColor: "#dc2626",
      priceFormat: {
        type: "price",
        precision: spec.digits,
        minMove: Math.pow(10, -spec.digits),
      },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: "#64748b",
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const maSeries = chart.addSeries(LineSeries, {
      color: "#3b82f6",
      lineWidth: 2,
      priceLineVisible: false,
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setOhlc(null);
        return;
      }
      const bar = param.seriesData.get(candleSeries) as
        | { open: number; high: number; low: number; close: number }
        | undefined;
      if (bar) setOhlc(bar);
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    maSeriesRef.current = maSeries;

    return () => {
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      maSeriesRef.current = null;
    };
  }, [darkMode, spec.digits]);

  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const maSeries = maSeriesRef.current;
    if (!candleSeries || !volumeSeries || !maSeries) return;

    const formatted = candles.map((c) => ({
      time: c.time as Time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeries.setData(formatted);

    if (showVolume) {
      volumeSeries.setData(
        candles.map((c) => ({
          time: c.time as Time,
          value: c.volume ?? 0,
          color: c.close >= c.open ? "rgba(22,163,74,0.35)" : "rgba(220,38,38,0.35)",
        }))
      );
    } else {
      volumeSeries.setData([]);
    }

    if (showMA && candles.length >= 20) {
      const maData: Array<{ time: Time; value: number }> = [];
      for (let i = 19; i < candles.length; i++) {
        let sum = 0;
        for (let j = i - 19; j <= i; j++) sum += candles[j].close;
        maData.push({
          time: candles[i].time as Time,
          value: Number((sum / 20).toFixed(spec.digits)),
        });
      }
      maSeries.setData(maData);
    } else {
      maSeries.setData([]);
    }
  }, [candles, showVolume, showMA, spec.digits]);

  // Draw Bid/Ask and open position/order price lines
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    const lines: Array<ReturnType<typeof candleSeries.createPriceLine>> = [];

    if (quote) {
      lines.push(
        candleSeries.createPriceLine({
          price: quote.bid,
          color: "#ef4444",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: "Bid",
        })
      );
      lines.push(
        candleSeries.createPriceLine({
          price: quote.ask,
          color: "#22c55e",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: "Ask",
        })
      );
    }

    positions
      .filter((p) => p.symbol === symbol && p.status === "open")
      .forEach((pos) => {
        lines.push(
          candleSeries.createPriceLine({
            price: pos.entryPrice,
            color: pos.side === "BUY" ? "#16a34a" : "#dc2626",
            lineWidth: 2,
            lineStyle: 0,
            axisLabelVisible: true,
            title: `${pos.side} ${pos.lots}`,
          })
        );
        if (pos.stopLoss) {
          lines.push(
            candleSeries.createPriceLine({
              price: pos.stopLoss,
              color: "#f97316",
              lineWidth: 1,
              lineStyle: 1,
              axisLabelVisible: true,
              title: "SL",
            })
          );
        }
        if (pos.takeProfit) {
          lines.push(
            candleSeries.createPriceLine({
              price: pos.takeProfit,
              color: "#0ea5e9",
              lineWidth: 1,
              lineStyle: 1,
              axisLabelVisible: true,
              title: "TP",
            })
          );
        }
      });

    orders
      .filter((o) => o.symbol === symbol && o.status === "pending")
      .forEach((ord) => {
        lines.push(
          candleSeries.createPriceLine({
            price: ord.triggerPrice,
            color: "#a855f7",
            lineWidth: 1,
            lineStyle: 3,
            axisLabelVisible: true,
            title: `${ord.orderType} ${ord.lots}`,
          })
        );
      });

    return () => {
      lines.forEach((line) => {
        try {
          candleSeries.removePriceLine(line);
        } catch {
          // ignore if chart already unmounted
        }
      });
    };
  }, [quote, positions, orders, symbol]);

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onTimeframeChange(tf)}
              className={`rounded px-2 py-1 text-xs font-medium transition ${
                timeframe === tf
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowMA((v) => !v)}
            className={`rounded border px-2 py-1 ${
              showMA
                ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            MA(20)
          </button>
          <button
            type="button"
            onClick={() => setShowVolume((v) => !v)}
            className={`rounded border px-2 py-1 ${
              showVolume
                ? "border-slate-400 bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            Volume
          </button>
          {quote?.delayed && (
            <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              {quote.source === "simulated" ? "Simulated prices" : "Delayed prices"}
            </span>
          )}
        </div>
      </div>

      {/* OHLC Readout */}
      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          {symbol} · {timeframe}
        </span>
        {ohlc ? (
          <div className="flex gap-3 tabular-nums">
            <span>O: {ohlc.open.toFixed(spec.digits)}</span>
            <span>H: {ohlc.high.toFixed(spec.digits)}</span>
            <span>L: {ohlc.low.toFixed(spec.digits)}</span>
            <span>C: {ohlc.close.toFixed(spec.digits)}</span>
          </div>
        ) : (
          <span>Hover chart for OHLC</span>
        )}
      </div>

      {/* Chart Canvas */}
      <div className="relative h-[380px] w-full md:h-[460px]">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 text-sm text-slate-600 dark:bg-slate-900/80 dark:text-slate-300">
            Loading chart data...
          </div>
        )}
        {error && !loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/90 p-4 text-sm text-red-600 dark:bg-slate-900/90 dark:text-red-400">
            {error}
          </div>
        )}
        {!loading && !error && candles.length === 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center text-sm text-slate-500">
            No data available for {symbol}.
          </div>
        )}
        <div ref={containerRef} className="h-full w-full" />
      </div>
    </div>
  );
}
