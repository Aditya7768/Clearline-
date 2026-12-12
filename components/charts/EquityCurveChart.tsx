"use client";

import React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EquityPoint } from "@/lib/metrics";
import { getCurrencySymbol } from "@/lib/format";

export function EquityCurveChart({
  data,
  unit,
  currency,
}: {
  data: EquityPoint[];
  unit: "money" | "r";
  currency: string;
}) {
  const sym = getCurrencySymbol(currency);
  const dataKey = unit === "money" ? "cumulativeMoney" : "cumulativeR";
  const lastVal = data.length > 0 ? data[data.length - 1][dataKey] : 0;
  const strokeColor = lastVal >= 0 ? "#15803D" : "#BA1A1A";
  const fillColor = lastVal >= 0 ? "#DCFCE7" : "#FFDAD6";

  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container text-[13px] text-light-on-surface-variant">
        No closed trades in this date range yet.
      </div>
    );
  }

  return (
    <div className="w-full h-56">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="#C2C7D1"
            opacity={0.45}
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#727780" }}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#727780" }}
            tickLine={false}
            axisLine={false}
            width={62}
            tickFormatter={(val: number) =>
              unit === "money"
                ? `${val < 0 ? "-" : ""}${sym}${Math.abs(val).toLocaleString()}`
                : `${val.toFixed(1)}R`
            }
          />
          <ReferenceLine y={0} stroke="#727780" strokeDasharray="4 4" />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const pt = payload[0].payload as EquityPoint;
              return (
                <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-3 py-2 shadow-md text-[12px]">
                  <p className="font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {pt.label}
                  </p>
                  <p className="font-mono tabular-nums mt-0.5">
                    Cumulative:{" "}
                    <strong>
                      {unit === "money"
                        ? `${pt.cumulativeMoney >= 0 ? "+" : "-"}${sym}${Math.abs(pt.cumulativeMoney).toFixed(2)}`
                        : `${pt.cumulativeR >= 0 ? "+" : ""}${pt.cumulativeR.toFixed(2)}R`}
                    </strong>
                  </p>
                  <p className="font-mono tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Trade:{" "}
                    {unit === "money"
                      ? `${pt.pnl >= 0 ? "+" : "-"}${sym}${Math.abs(pt.pnl).toFixed(2)}`
                      : `${pt.rMultiple >= 0 ? "+" : ""}${pt.rMultiple.toFixed(2)}R`}
                  </p>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={strokeColor}
            strokeWidth={2.5}
            fill={fillColor}
            fillOpacity={0.55}
            activeDot={{ r: 5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
