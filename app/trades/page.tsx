"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Modal,
  SlideOver,
  inputBaseClass,
} from "@/components/ui";
import {
  formatDateTimeInTz,
  formatMoney,
  formatPct,
  formatR,
} from "@/lib/format";
import { calculateMetrics } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import type { Trade } from "@/lib/types";

type SortKey =
  | "openTime"
  | "symbol"
  | "direction"
  | "lots"
  | "riskPct"
  | "pnl"
  | "rMultiple";

export default function TradesPage() {
  const router = useRouter();
  const {
    profile,
    filteredTradesByDate,
    deletedTrades,
    tags,
    tradeFilterPreset,
    setTradeFilterPreset,
    setAddTradeModalOpen,
    setAddTradeModalTab,
    addTradeFromInput,
    updateTrade,
    closeOpenTrade,
    cloneTrade,
    softDeleteTrade,
    restoreTrade,
    bulkTagTrades,
    bulkSoftDeleteTrades,
    pushToast,
  } = useStore();

  const [viewTrash, setViewTrash] = useState(false);
  const [search, setSearch] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("ALL");
  const [directionFilter, setDirectionFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [setupFilter, setSetupFilter] = useState("ALL");
  const [emotionFilter, setEmotionFilter] = useState("ALL");
  const [weekdayFilter, setWeekdayFilter] = useState("ALL");

  const [sortKey, setSortKey] = useState<SortKey>("openTime");
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Column picker (TRD-8)
  const [colPickerOpen, setColPickerOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    lots: true,
    risk: true,
    r: true,
    setup: true,
    emotion: true,
    entryMethod: false,
  });

  // Bulk selection (TRD-8)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSetup, setBulkSetup] = useState("");
  const [bulkEmotion, setBulkEmotion] = useState("");

  // Slide-over for Add / Edit / Close trade (TRD-5)
  const [slideOpen, setSlideOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [closingTrade, setClosingTrade] = useState<Trade | null>(null);

  // Delete confirmation modal (TRD-6)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Slide-over form state
  const [fSymbol, setFSymbol] = useState("XAUUSD");
  const [fDir, setFDir] = useState<"Buy" | "Sell">("Buy");
  const [fOpenTime, setFOpenTime] = useState("2026-12-10 09:30");
  const [fCloseTime, setFCloseTime] = useState("2026-12-10 10:00");
  const [fEntry, setFEntry] = useState("2645.00");
  const [fExit, setFExit] = useState("2650.00");
  const [fSl, setFSl] = useState("2640.00");
  const [fLots, setFLots] = useState("0.50");
  const [fPnl, setFPnl] = useState("250.00");
  const [fSetup, setFSetup] = useState("");
  const [fEmotion, setFEmotion] = useState("");
  const [fNotes, setFNotes] = useState("");
  const [fError, setFError] = useState<string | null>(null);

  // Apply breakdown preset when navigating from Dashboard
  useEffect(() => {
    if (!tradeFilterPreset) return;
    const { dimension, value } = tradeFilterPreset;
    if (dimension === "symbol" && value) setSymbolFilter(value);
    if (dimension === "setup" && value) setSetupFilter(value);
    if (dimension === "emotion" && value) setEmotionFilter(value);
    if (dimension === "weekday" && value) setWeekdayFilter(value);
    setTradeFilterPreset(null);
  }, [tradeFilterPreset, setTradeFilterPreset]);

  const uniqueSymbols = useMemo(
    () => Array.from(new Set(filteredTradesByDate.map((t) => t.symbol))).sort(),
    [filteredTradesByDate]
  );
  const setupOptions = useMemo(
    () => tags.filter((t) => t.kind === "setup").map((t) => t.name),
    [tags]
  );
  const emotionOptions = useMemo(
    () => tags.filter((t) => t.kind === "emotion").map((t) => t.name),
    [tags]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filteredTradesByDate.filter((t) => {
      if (symbolFilter !== "ALL" && t.symbol !== symbolFilter) return false;
      if (directionFilter !== "ALL" && t.direction !== directionFilter)
        return false;
      if (statusFilter === "within" && t.brokeRules.length > 0) return false;
      if (statusFilter === "broken" && t.brokeRules.length === 0) return false;
      if (setupFilter !== "ALL" && (t.setupTag ?? "Untagged") !== setupFilter)
        return false;
      if (
        emotionFilter !== "ALL" &&
        (t.emotionTag ?? "Untagged") !== emotionFilter
      )
        return false;
      if (weekdayFilter !== "ALL") {
        const wd = new Intl.DateTimeFormat("en-US", {
          weekday: "long",
          timeZone: profile.timezone,
        }).format(new Date(t.openTime));
        if (wd !== weekdayFilter) return false;
      }
      if (q) {
        const hay = `${t.symbol} ${t.setupTag ?? ""} ${t.emotionTag ?? ""} ${t.notes} ${t.ticket ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    filteredTradesByDate,
    search,
    symbolFilter,
    directionFilter,
    statusFilter,
    setupFilter,
    emotionFilter,
    weekdayFilter,
    profile.timezone,
  ]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "openTime":
          cmp = a.openTime.localeCompare(b.openTime);
          break;
        case "symbol":
          cmp = a.symbol.localeCompare(b.symbol);
          break;
        case "direction":
          cmp = a.direction.localeCompare(b.direction);
          break;
        case "lots":
          cmp = a.lots - b.lots;
          break;
        case "riskPct":
          cmp = (a.riskPct ?? -999) - (b.riskPct ?? -999);
          break;
        case "pnl":
          cmp = (a.pnl ?? -999999) - (b.pnl ?? -999999);
          break;
        case "rMultiple":
          cmp = (a.rMultiple ?? -999) - (b.rMultiple ?? -999);
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = sorted.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const summary = useMemo(
    () => calculateMetrics(filtered, profile.accountSize),
    [filtered, profile.accountSize]
  );

  const hasFilters =
    search !== "" ||
    symbolFilter !== "ALL" ||
    directionFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    setupFilter !== "ALL" ||
    emotionFilter !== "ALL" ||
    weekdayFilter !== "ALL";

  function clearFilters() {
    setSearch("");
    setSymbolFilter("ALL");
    setDirectionFilter("ALL");
    setStatusFilter("ALL");
    setSetupFilter("ALL");
    setEmotionFilter("ALL");
    setWeekdayFilter("ALL");
    setPage(1);
  }

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc((a) => !a);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  }

  function openAddSlideOver() {
    setEditingTrade(null);
    setClosingTrade(null);
    setFSymbol("XAUUSD");
    setFDir("Buy");
    setFOpenTime(new Date().toISOString().slice(0, 16).replace("T", " "));
    setFCloseTime(new Date().toISOString().slice(0, 16).replace("T", " "));
    setFEntry("2645.00");
    setFExit("2650.00");
    setFSl("2640.00");
    setFLots("0.50");
    setFPnl("250.00");
    setFSetup("London breakout");
    setFEmotion("Calm");
    setFNotes("");
    setFError(null);
    setSlideOpen(true);
  }

  function openEditSlideOver(t: Trade) {
    setClosingTrade(null);
    setEditingTrade(t);
    setFSymbol(t.symbol);
    setFDir(t.direction);
    setFOpenTime(t.openTime.slice(0, 16).replace("T", " "));
    setFCloseTime(
      t.closeTime ? t.closeTime.slice(0, 16).replace("T", " ") : ""
    );
    setFEntry(String(t.entry));
    setFExit(t.exit !== null ? String(t.exit) : "");
    setFSl(t.stopLoss !== null ? String(t.stopLoss) : "");
    setFLots(String(t.lots));
    setFPnl(t.pnl !== null ? String(t.pnl) : "");
    setFSetup(t.setupTag ?? "");
    setFEmotion(t.emotionTag ?? "");
    setFNotes(t.notes);
    setFError(null);
    setSlideOpen(true);
  }

  function openCloseSlideOver(t: Trade) {
    setEditingTrade(null);
    setClosingTrade(t);
    setFExit(String(t.entry));
    setFCloseTime(new Date().toISOString().slice(0, 16).replace("T", " "));
    setFPnl("0");
    setFError(null);
    setSlideOpen(true);
  }

  function handleSlideSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFError(null);

    if (closingTrade) {
      const exitNum = Number(fExit);
      const pnlNum = Number(fPnl);
      if (!Number.isFinite(exitNum) || exitNum <= 0 || !Number.isFinite(pnlNum)) {
        setFError("Enter valid exit price and result.");
        return;
      }
      closeOpenTrade({
        tradeId: closingTrade.id,
        exit: exitNum,
        closeTime: fCloseTime || new Date().toISOString(),
        pnl: pnlNum,
      });
      setSlideOpen(false);
      return;
    }

    if (editingTrade) {
      const entryNum = Number(fEntry);
      const lotsNum = Number(fLots);
      const slNum = fSl.trim() ? Number(fSl) : null;
      const exitNum = fExit.trim() ? Number(fExit) : null;
      const pnlNum = fPnl.trim() ? Number(fPnl) : null;

      if (!fSymbol.trim() || !Number.isFinite(entryNum) || entryNum <= 0 || !Number.isFinite(lotsNum) || lotsNum <= 0) {
        setFError("Symbol, valid entry price, and lots are required.");
        return;
      }

      const res = updateTrade(editingTrade.id, {
        symbol: fSymbol.trim().toUpperCase(),
        direction: fDir,
        entry: entryNum,
        exit: exitNum,
        stopLoss: slNum,
        lots: lotsNum,
        pnl: pnlNum,
        setupTag: fSetup || null,
        emotionTag: fEmotion || null,
        notes: fNotes,
      });
      if (res.ok && res.trade) {
        pushToast({
          tone: res.trade.brokeRules.length > 0 ? "warning" : "positive",
          title: "Trade updated & re-checked",
          message:
            res.trade.brokeRules.length > 0
              ? res.trade.brokeRules.map((b) => b.label).join(", ")
              : "Within rules",
        });
      }
      setSlideOpen(false);
      return;
    }

    const res = addTradeFromInput({
      symbol: fSymbol,
      direction: fDir,
      openTime: fOpenTime,
      closeTime: fCloseTime || null,
      entry: fEntry,
      exit: fExit || null,
      stopLoss: fSl || null,
      lots: fLots,
      pnl: fPnl || null,
      setupTag: fSetup || null,
      emotionTag: fEmotion || null,
      notes: fNotes,
      entryMethod: "manual",
    });
    if (!res.ok) {
      setFError(res.errors?.join(" ") ?? "Could not save trade.");
      return;
    }
    setSlideOpen(false);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleSelectAllPage() {
    const pageIds = paginated.map((t) => t.id);
    const allSelected = pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }

  return (
    <AppShell title="Trades">
      {/* Filter Bar (TRD-3 & TRD-4) */}
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex-1 min-w-[210px] relative">
            <label htmlFor="trade-search" className="sr-only">
              Search trades
            </label>
            <Search
              className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="trade-search"
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search symbol, setup, emotion, ticket, or notes..."
              className="w-full pl-9 pr-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest font-body text-[14px] focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <select
            aria-label="Filter by symbol"
            value={symbolFilter}
            onChange={(e) => {
              setSymbolFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-label text-[12px] font-semibold"
          >
            <option value="ALL">All symbols</option>
            {uniqueSymbols.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by direction"
            value={directionFilter}
            onChange={(e) => {
              setDirectionFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-label text-[12px] font-semibold"
          >
            <option value="ALL">All directions</option>
            <option value="Buy">Buy</option>
            <option value="Sell">Sell</option>
          </select>

          <select
            aria-label="Filter by rule status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-label text-[12px] font-semibold"
          >
            <option value="ALL">All rule statuses</option>
            <option value="within">Within rules</option>
            <option value="broken">Broke rules</option>
          </select>

          <select
            aria-label="Filter by setup"
            value={setupFilter}
            onChange={(e) => {
              setSetupFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-label text-[12px] font-semibold"
          >
            <option value="ALL">All setups</option>
            {setupOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by emotion"
            value={emotionFilter}
            onChange={(e) => {
              setEmotionFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-label text-[12px] font-semibold"
          >
            <option value="ALL">All emotions</option>
            {emotionOptions.map((em) => (
              <option key={em} value={em}>
                {em}
              </option>
            ))}
          </select>

          {hasFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}

          <div className="ml-auto flex items-center gap-2 relative">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setColPickerOpen((o) => !o)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Columns
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setAddTradeModalTab("csv");
                setAddTradeModalOpen(true);
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              Import
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openAddSlideOver}
            >
              <Plus className="w-3.5 h-3.5" />
              Quick slide-over
            </Button>

            {colPickerOpen && (
              <div className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3 shadow-lg flex flex-col gap-2 text-[13px]">
                {(
                  [
                    ["lots", "Lots"],
                    ["risk", "Risk %"],
                    ["r", "R multiple"],
                    ["setup", "Setup tag"],
                    ["emotion", "Emotion tag"],
                    ["entryMethod", "Entry method"],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visibleCols[k]}
                      onChange={(e) =>
                        setVisibleCols((p) => ({
                          ...p,
                          [k]: e.target.checked,
                        }))
                      }
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Summary Strip (TRD-4) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Showing <strong className="text-light-on-surface dark:text-dark-on-surface">{filtered.length}</strong>{" "}
            {weekdayFilter !== "ALL" ? `(${weekdayFilter}) ` : ""}trades · Filtered result:{" "}
            <strong
              className={
                summary.totalPnl >= 0
                  ? "text-positive dark:text-emerald-400"
                  : "text-negative dark:text-red-400"
              }
            >
              {formatMoney(summary.totalPnl, profile.currency)}
            </strong>{" "}
            · Win rate{" "}
            <strong className="text-light-on-surface dark:text-dark-on-surface">
              {formatPct(summary.winRate, 1)}
            </strong>
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setViewTrash((v) => !v)}
              className="font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
            >
              {viewTrash
                ? "Back to active trades"
                : `Trash (${deletedTrades.length})`}
            </button>
          </div>
        </div>
      </Card>

      {/* Bulk action bar (TRD-8) */}
      {selectedIds.length > 0 && !viewTrash && (
        <Card className="py-3 px-4 flex flex-wrap items-center gap-3 bg-light-secondary-container/40 dark:bg-dark-secondary-container/40">
          <span className="font-label text-[13px] font-semibold">
            {selectedIds.length} selected
          </span>
          <select
            aria-label="Bulk setup tag"
            value={bulkSetup}
            onChange={(e) => setBulkSetup(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-1.5 text-[12px]"
          >
            <option value="">Set setup tag...</option>
            {setupOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Bulk emotion tag"
            value={bulkEmotion}
            onChange={(e) => setBulkEmotion(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-1.5 text-[12px]"
          >
            <option value="">Set emotion tag...</option>
            {emotionOptions.map((em) => (
              <option key={em} value={em}>
                {em}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!bulkSetup && !bulkEmotion}
            onClick={() => {
              bulkTagTrades(
                selectedIds,
                bulkSetup || undefined,
                bulkEmotion || undefined
              );
              setSelectedIds([]);
              setBulkSetup("");
              setBulkEmotion("");
            }}
          >
            Apply tags
          </Button>
          <Button
            type="button"
            size="sm"
            variant="danger"
            onClick={() => {
              bulkSoftDeleteTrades(selectedIds);
              setSelectedIds([]);
            }}
          >
            Delete selected
          </Button>
        </Card>
      )}

      {/* Trash View (30-day restore, TRD-6) */}
      {viewTrash ? (
        <Card noPadding className="overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-headline text-[18px] font-semibold">
              Recently deleted trades (restorable for 30 days)
            </h2>
          </div>
          {deletedTrades.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-light-on-surface-variant">
              Trash is empty.
            </div>
          ) : (
            <DataTable
              headers={
                <>
                  <th className="px-4 py-3 text-[12px] font-semibold">Date</th>
                  <th className="px-4 py-3 text-[12px] font-semibold">Symbol</th>
                  <th className="px-4 py-3 text-[12px] font-semibold">Result</th>
                  <th className="px-4 py-3 text-[12px] font-semibold text-right">
                    Action
                  </th>
                </>
              }
            >
              {deletedTrades.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {formatDateTimeInTz(t.openTime, profile.timezone)}
                  </td>
                  <td className="px-4 py-3 font-label text-[14px] font-semibold">
                    {t.symbol} ({t.direction})
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {formatMoney(t.pnl, profile.currency)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => restoreTrade(t.id)}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </Button>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      ) : paginated.length === 0 ? (
        <EmptyState
          title={
            hasFilters
              ? "No trades match these filters"
              : "No trades logged yet"
          }
          description={
            hasFilters
              ? "Adjust or clear your active filters to see matching trades."
              : "Log a trade by hand or import a broker CSV to start tracking your discipline."
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Button variant="primary" onClick={openAddSlideOver}>
                Add your first trade
              </Button>
            )
          }
        />
      ) : (
        <Card noPadding className="overflow-hidden">
          <DataTable
            headers={
              <>
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all rows on page"
                    checked={
                      paginated.length > 0 &&
                      paginated.every((t) => selectedIds.includes(t.id))
                    }
                    onChange={toggleSelectAllPage}
                  />
                </th>
                {(
                  [
                    ["openTime", "Date"],
                    ["symbol", "Symbol"],
                    ["direction", "Direction"],
                  ] as Array<[SortKey, string]>
                ).map(([key, label]) => (
                  <th key={key} className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort(key)}
                      className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                    >
                      {label}
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                {visibleCols.lots && (
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("lots")}
                      className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-on-surface-variant cursor-pointer"
                    >
                      Lots <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.risk && (
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("riskPct")}
                      className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-on-surface-variant cursor-pointer"
                    >
                      Risk % <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("pnl")}
                    className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-on-surface-variant cursor-pointer"
                  >
                    Result <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {visibleCols.r && (
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("rMultiple")}
                      className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-on-surface-variant cursor-pointer"
                    >
                      R <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.setup && (
                  <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Setup
                  </th>
                )}
                {visibleCols.emotion && (
                  <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Emotion
                  </th>
                )}
                {visibleCols.entryMethod && (
                  <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Source
                  </th>
                )}
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Rule status
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant text-right">
                  Actions
                </th>
              </>
            }
          >
            {paginated.map((t) => {
              const broken = t.brokeRules.length > 0;
              const isOpen = t.closeTime === null || t.pnl === null;
              return (
                <tr
                  key={t.id}
                  onClick={() => router.push(`/trades/${t.id}`)}
                  className="cursor-pointer hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors"
                >
                  <td
                    className="px-3 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select trade ${t.symbol}`}
                      checked={selectedIds.includes(t.id)}
                      onChange={() => toggleSelect(t.id)}
                    />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-[12px] text-light-on-surface-variant tabular-nums">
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
                  {visibleCols.lots && (
                    <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] tabular-nums">
                      {t.lots.toFixed(2)}
                    </td>
                  )}
                  {visibleCols.risk && (
                    <td
                      className={`px-4 py-3 whitespace-nowrap text-right font-mono text-[12px] tabular-nums ${
                        t.brokeRules.some((b) => b.code === "max_risk")
                          ? "text-negative font-semibold"
                          : ""
                      }`}
                    >
                      {t.riskPct !== null ? `${t.riskPct.toFixed(2)}%` : "—"}
                    </td>
                  )}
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
                  {visibleCols.r && (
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
                  )}
                  {visibleCols.setup && (
                    <td className="px-4 py-3 whitespace-nowrap">
                      {t.setupTag ? (
                        <Badge tone="neutral">{t.setupTag}</Badge>
                      ) : (
                        <span className="text-[12px] text-light-on-surface-variant">
                          —
                        </span>
                      )}
                    </td>
                  )}
                  {visibleCols.emotion && (
                    <td className="px-4 py-3 whitespace-nowrap text-[13px] text-light-on-surface-variant">
                      {t.emotionTag ?? "—"}
                    </td>
                  )}
                  {visibleCols.entryMethod && (
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[12px] uppercase text-light-on-surface-variant">
                      {t.entryMethod}
                    </td>
                  )}
                  <td className="px-4 py-3 whitespace-nowrap">
                    {broken ? (
                      <Badge tone="negative">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {t.brokeRules[0].label}
                        {t.brokeRules.length > 1
                          ? ` +${t.brokeRules.length - 1}`
                          : ""}
                      </Badge>
                    ) : (
                      <Badge tone="positive">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Within rules
                      </Badge>
                    )}
                  </td>
                  <td
                    className="px-4 py-3 whitespace-nowrap text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      {isOpen && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => openCloseSlideOver(t)}
                        >
                          Close
                        </Button>
                      )}
                      <button
                        type="button"
                        title="Edit trade"
                        onClick={() => openEditSlideOver(t)}
                        className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Clone trade"
                        onClick={() => cloneTrade(t.id)}
                        className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Delete trade"
                        onClick={() => setConfirmDeleteId(t.id)}
                        className="p-1.5 rounded hover:bg-negative-container text-negative cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>

          {/* Pagination (TRD-2) */}
          <footer className="px-5 py-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-low dark:bg-dark-surface-container">
            <div className="flex items-center gap-3">
              <span className="font-body text-[13px] text-light-on-surface-variant tabular-nums">
                Page {safePage} of {totalPages} · {sorted.length} total trades
              </span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2 py-1 text-[12px]"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </footer>
        </Card>
      )}

      {/* Slide-over for Add / Edit / Close Open Trade (TRD-5) */}
      <SlideOver
        open={slideOpen}
        onClose={() => setSlideOpen(false)}
        title={
          closingTrade
            ? `Close open trade — ${closingTrade.symbol}`
            : editingTrade
            ? `Edit trade — ${editingTrade.symbol}`
            : "Add trade by hand"
        }
        subtitle="Rules check runs automatically when you save."
      >
        <form onSubmit={handleSlideSubmit} className="flex flex-col gap-4">
          {fError && (
            <div className="p-3 rounded-lg bg-negative-container text-on-negative-container text-[13px]">
              {fError}
            </div>
          )}

          {closingTrade ? (
            <>
              <FormField label="Exit price" htmlFor="so-exit">
                <input
                  id="so-exit"
                  className={`${inputBaseClass} font-mono`}
                  value={fExit}
                  onChange={(e) => setFExit(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Close time (UTC)" htmlFor="so-close">
                <input
                  id="so-close"
                  className={`${inputBaseClass} font-mono`}
                  value={fCloseTime}
                  onChange={(e) => setFCloseTime(e.target.value)}
                  required
                />
              </FormField>
              <FormField
                label={`Net result (${profile.currency})`}
                htmlFor="so-pnl"
              >
                <input
                  id="so-pnl"
                  className={`${inputBaseClass} font-mono`}
                  value={fPnl}
                  onChange={(e) => setFPnl(e.target.value)}
                  required
                />
              </FormField>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Symbol" htmlFor="so-sym">
                <input
                  id="so-sym"
                  className={inputBaseClass}
                  value={fSymbol}
                  onChange={(e) => setFSymbol(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Direction" htmlFor="so-dir">
                <select
                  id="so-dir"
                  className={inputBaseClass}
                  value={fDir}
                  onChange={(e) => setFDir(e.target.value as "Buy" | "Sell")}
                >
                  <option value="Buy">Buy</option>
                  <option value="Sell">Sell</option>
                </select>
              </FormField>
              {!editingTrade && (
                <FormField
                  label={`Open time (${profile.timezone})`}
                  htmlFor="so-open"
                >
                  <input
                    id="so-open"
                    className={`${inputBaseClass} font-mono`}
                    value={fOpenTime}
                    onChange={(e) => setFOpenTime(e.target.value)}
                    required
                  />
                </FormField>
              )}
              {!editingTrade && (
                <FormField label="Close time (optional)" htmlFor="so-ctime">
                  <input
                    id="so-ctime"
                    className={`${inputBaseClass} font-mono`}
                    value={fCloseTime}
                    onChange={(e) => setFCloseTime(e.target.value)}
                  />
                </FormField>
              )}
              <FormField label="Entry price" htmlFor="so-entry">
                <input
                  id="so-entry"
                  className={`${inputBaseClass} font-mono`}
                  value={fEntry}
                  onChange={(e) => setFEntry(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Exit price" htmlFor="so-exit2">
                <input
                  id="so-exit2"
                  className={`${inputBaseClass} font-mono`}
                  value={fExit}
                  onChange={(e) => setFExit(e.target.value)}
                />
              </FormField>
              <FormField label="Stop loss" htmlFor="so-sl">
                <input
                  id="so-sl"
                  className={`${inputBaseClass} font-mono`}
                  value={fSl}
                  onChange={(e) => setFSl(e.target.value)}
                />
              </FormField>
              <FormField label="Lots" htmlFor="so-lots">
                <input
                  id="so-lots"
                  className={`${inputBaseClass} font-mono`}
                  value={fLots}
                  onChange={(e) => setFLots(e.target.value)}
                  required
                />
              </FormField>
              <FormField
                label={`Result (${profile.currency})`}
                htmlFor="so-res"
              >
                <input
                  id="so-res"
                  className={`${inputBaseClass} font-mono`}
                  value={fPnl}
                  onChange={(e) => setFPnl(e.target.value)}
                />
              </FormField>
              <FormField label="Setup tag" htmlFor="so-setup">
                <select
                  id="so-setup"
                  className={inputBaseClass}
                  value={fSetup}
                  onChange={(e) => setFSetup(e.target.value)}
                >
                  <option value="">None</option>
                  {setupOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Emotion tag" htmlFor="so-emo">
                <select
                  id="so-emo"
                  className={inputBaseClass}
                  value={fEmotion}
                  onChange={(e) => setFEmotion(e.target.value)}
                >
                  <option value="">None</option>
                  {emotionOptions.map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Notes" htmlFor="so-notes">
                  <textarea
                    id="so-notes"
                    rows={3}
                    className={inputBaseClass}
                    value={fNotes}
                    onChange={(e) => setFNotes(e.target.value)}
                  />
                </FormField>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSlideOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {closingTrade ? "Close & check rules" : "Save & check rules"}
            </Button>
          </div>
        </form>
      </SlideOver>

      {/* Delete Confirmation Modal (TRD-6) */}
      <Modal
        open={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        title="Delete this trade?"
        subtitle="It will be moved to Trash and can be restored for 30 days."
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => setConfirmDeleteId(null)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (confirmDeleteId) softDeleteTrade(confirmDeleteId);
              setConfirmDeleteId(null);
            }}
          >
            Move to Trash
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
