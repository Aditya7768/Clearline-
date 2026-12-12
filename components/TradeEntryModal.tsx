"use client";

import React, { useMemo, useState } from "react";
import {
  Badge,
  Button,
  FormField,
  Modal,
  Tabs,
  inputBaseClass,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import {
  autoGuessCsvMapping,
  buildProblemRowsCsv,
  parseCsvText,
  parseStatementTextOrHtml,
  previewMappedImport,
  type CsvColumnMapping,
} from "@/lib/trade-entry";

const SAMPLE_CSV = `Ticket,Symbol,Type,Open Time,Close Time,Lots,Open Price,Close Price,S/L,T/P,Commission,Profit
61001,XAUUSD,Buy,2026-12-09 09:15:00,2026-12-09 09:48:00,0.40,2641.20,2647.20,2636.20,2651.20,-2.80,240.00
61002,EURUSD,Sell,2026-12-09 10:05:00,2026-12-09 10:42:00,1.00,1.0575,1.0555,1.0595,1.0535,-4.00,200.00
61003,GBPUSD,Buy,2026-12-09 13:30:00,2026-12-09 13:55:00,1.20,1.2730,1.2705,,1.2775,-4.50,-300.00`;

const SAMPLE_STATEMENT = `62001\t2026.12.09 08:25:00\tbuy\t0.50\tXAUUSD\t2638.00\t2633.00\t2648.00\t2026.12.09 09:05:00\t2644.50\t325.00
62002\t2026.12.09 11:10:00\tsell\t1.00\tEURUSD\t1.0580\t1.0600\t1.0540\t2026.12.09 11:45:00\t1.0562\t180.00`;

function downloadTextFile(filename: string, content: string, mime = "text/csv") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function TradeEntryModal() {
  const {
    addTradeModalOpen,
    setAddTradeModalOpen,
    addTradeModalTab,
    setAddTradeModalTab,
    profile,
    tags,
    activeTrades,
    importLogs,
    addTradeFromInput,
    commitImportedTrades,
  } = useStore();

  const setupTags = tags.filter((t) => t.kind === "setup");
  const emotionTags = tags.filter((t) => t.kind === "emotion");

  // Manual full form state
  const [mSymbol, setMSymbol] = useState("XAUUSD");
  const [mDir, setMDir] = useState<"Buy" | "Sell">("Buy");
  const [mOpenTime, setMOpenTime] = useState("2026-12-10 09:15");
  const [mCloseTime, setMCloseTime] = useState("2026-12-10 09:45");
  const [mEntry, setMEntry] = useState("2645.00");
  const [mExit, setMExit] = useState("2651.00");
  const [mSl, setMSl] = useState("2640.00");
  const [mTp, setMTp] = useState("2655.00");
  const [mLots, setMLots] = useState("0.50");
  const [mFees, setMFees] = useState("-3.50");
  const [mPnl, setMPnl] = useState("300.00");
  const [mSetup, setMSetup] = useState("London breakout");
  const [mEmotion, setMEmotion] = useState("Calm");
  const [mNotes, setMNotes] = useState("");
  const [formErrors, setFormErrors] = useState<string[]>([]);

  // Quick add state (one-line form for an open trade)
  const [qSymbol, setQSymbol] = useState("EURUSD");
  const [qDir, setQDir] = useState<"Buy" | "Sell">("Buy");
  const [qLots, setQLots] = useState("1.00");
  const [qEntry, setQEntry] = useState("1.0565");
  const [qSl, setQSl] = useState("1.0545");

  // CSV 4-step wizard state
  const [csvStep, setCsvStep] = useState<1 | 2 | 3 | 4>(1);
  const [csvFilename, setCsvFilename] = useState("trades_export.csv");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [csvMapping, setCsvMapping] = useState<CsvColumnMapping>({
    symbol: "",
    direction: "",
    openTime: "",
    lots: "",
    entry: "",
  });
  const [csvTimezone, setCsvTimezone] = useState(profile.timezone || "UTC");
  const [csvDragOver, setCsvDragOver] = useState(false);

  // Statement paste state
  const [stmtText, setStmtText] = useState("");
  const [stmtTz, setStmtTz] = useState(profile.timezone || "UTC");
  const [stmtPreviewOpen, setStmtPreviewOpen] = useState(false);

  // Screenshot extraction state (P2)
  const [scrFilename, setScrFilename] = useState<string | null>(null);
  const [scrSymbol, setScrSymbol] = useState("XAUUSD");
  const [scrDir, setScrDir] = useState<"Buy" | "Sell">("Buy");
  const [scrLots, setScrLots] = useState("0.40");
  const [scrEntry, setScrEntry] = useState("2644.80");
  const [scrSl, setScrSl] = useState("2639.80");
  const [scrPnl, setScrPnl] = useState("210.00");

  const csvPreview = useMemo(() => {
    if (csvRows.length === 0) return null;
    return previewMappedImport({
      rows: csvRows,
      mapping: csvMapping,
      existingTrades: activeTrades,
      accountSize: profile.accountSize,
      sourceTimezone: csvTimezone,
      entryMethod: "csv",
      sourceRef: csvFilename,
    });
  }, [csvRows, csvMapping, activeTrades, profile.accountSize, csvTimezone, csvFilename]);

  const stmtPreview = useMemo(() => {
    if (!stmtPreviewOpen || !stmtText.trim()) return null;
    const parsed = parseStatementTextOrHtml(stmtText);
    if (parsed.rows.length === 0) return { parsed, preview: null };
    const mapping = autoGuessCsvMapping(parsed.headers);
    const preview = previewMappedImport({
      rows: parsed.rows,
      mapping,
      existingTrades: activeTrades,
      accountSize: profile.accountSize,
      sourceTimezone: stmtTz,
      entryMethod: "statement",
      sourceRef: "statement-paste",
    });
    return { parsed, preview };
  }, [stmtPreviewOpen, stmtText, activeTrades, profile.accountSize, stmtTz]);

  function handleClose() {
    setFormErrors([]);
    setAddTradeModalOpen(false);
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = addTradeFromInput({
      symbol: mSymbol,
      direction: mDir,
      openTime: mOpenTime,
      closeTime: mCloseTime || null,
      entry: mEntry,
      exit: mExit || null,
      stopLoss: mSl || null,
      takeProfit: mTp || null,
      lots: mLots,
      fees: mFees || 0,
      pnl: mPnl || null,
      setupTag: mSetup || null,
      emotionTag: mEmotion || null,
      notes: mNotes,
      entryMethod: "manual",
    });
    if (!res.ok) {
      setFormErrors(res.errors ?? ["Invalid trade input."]);
      return;
    }
    handleClose();
  }

  function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nowLocal = new Date().toISOString();
    const res = addTradeFromInput({
      symbol: qSymbol,
      direction: qDir,
      openTime: nowLocal,
      closeTime: null,
      entry: qEntry,
      stopLoss: qSl || null,
      lots: qLots,
      pnl: null,
      entryMethod: "quick",
    });
    if (!res.ok) {
      setFormErrors(res.errors ?? ["Invalid quick add input."]);
      return;
    }
    handleClose();
  }

  function loadCsvContent(text: string, filename: string) {
    const parsed = parseCsvText(text);
    setCsvFilename(filename);
    setCsvHeaders(parsed.headers);
    setCsvRows(parsed.rows);
    setCsvMapping(autoGuessCsvMapping(parsed.headers));
    setCsvStep(parsed.rows.length > 0 ? 2 : 1);
  }

  function handleCsvFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      loadCsvContent(String(reader.result ?? ""), file.name);
    };
    reader.readAsText(file);
  }

  function handleConfirmCsvImport() {
    if (!csvPreview || csvPreview.validTrades.length === 0) return;
    commitImportedTrades({
      validTrades: csvPreview.validTrades,
      source: csvFilename,
      skippedCount: csvPreview.duplicateTrades.length,
      problemCount: csvPreview.problems.length,
    });
    setCsvStep(1);
    setCsvRows([]);
    handleClose();
  }

  function handleConfirmStatementImport() {
    if (!stmtPreview?.preview || stmtPreview.preview.validTrades.length === 0) {
      return;
    }
    commitImportedTrades({
      validTrades: stmtPreview.preview.validTrades,
      source: "MT4/MT5 Statement Paste",
      skippedCount: stmtPreview.preview.duplicateTrades.length,
      problemCount: stmtPreview.preview.problems.length,
    });
    setStmtText("");
    setStmtPreviewOpen(false);
    handleClose();
  }

  function handleScreenshotUpload(file: File | undefined) {
    if (!file) return;
    setScrFilename(file.name);
    // Extract symbol heuristic from filename if present (never saved until confirmed)
    const upper = file.name.toUpperCase();
    if (upper.includes("EURUSD")) setScrSymbol("EURUSD");
    else if (upper.includes("GBPUSD")) setScrSymbol("GBPUSD");
    else if (upper.includes("NAS100")) setScrSymbol("NAS100");
    else setScrSymbol("XAUUSD");
  }

  function handleConfirmScreenshot(e: React.FormEvent) {
    e.preventDefault();
    const res = addTradeFromInput({
      symbol: scrSymbol,
      direction: scrDir,
      openTime: new Date().toISOString(),
      closeTime: new Date().toISOString(),
      entry: scrEntry,
      exit: scrEntry,
      stopLoss: scrSl || null,
      lots: scrLots,
      pnl: scrPnl || null,
      entryMethod: "screenshot",
      sourceRef: scrFilename ?? "screenshot-upload",
    });
    if (!res.ok) {
      setFormErrors(res.errors ?? ["Invalid screenshot fields."]);
      return;
    }
    setScrFilename(null);
    handleClose();
  }

  return (
    <Modal
      open={addTradeModalOpen}
      onClose={handleClose}
      title="Add or import trades"
      subtitle="Every entry method runs through the same validation, deduplication, UTC normalization, and rules check."
      maxWidth="max-w-3xl"
    >
      <div className="flex flex-col gap-4">
        <Tabs
          ariaLabel="Trade entry methods"
          activeKey={addTradeModalTab}
          onChange={(k) => {
            setFormErrors([]);
            setAddTradeModalTab(
              k as "manual" | "quick" | "csv" | "statement" | "screenshot"
            );
          }}
          tabs={[
            { key: "manual", label: "Manual form" },
            { key: "quick", label: "Quick add" },
            { key: "csv", label: "CSV import" },
            { key: "statement", label: "Statement paste" },
            { key: "screenshot", label: "Screenshot" },
          ]}
        />

        {formErrors.length > 0 && (
          <div className="rounded-lg bg-negative-container text-on-negative-container p-3 text-[13px]">
            {formErrors.map((err, i) => (
              <p key={i}>{err}</p>
            ))}
          </div>
        )}

        {/* 1. Manual Full Form */}
        {addTradeModalTab === "manual" && (
          <form onSubmit={handleManualSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="Symbol" htmlFor="m-symbol">
                <input
                  id="m-symbol"
                  className={inputBaseClass}
                  value={mSymbol}
                  onChange={(e) => setMSymbol(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Direction" htmlFor="m-dir">
                <select
                  id="m-dir"
                  className={inputBaseClass}
                  value={mDir}
                  onChange={(e) => setMDir(e.target.value as "Buy" | "Sell")}
                >
                  <option value="Buy">Buy</option>
                  <option value="Sell">Sell</option>
                </select>
              </FormField>
              <FormField label="Lots / Size" htmlFor="m-lots">
                <input
                  id="m-lots"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={mLots}
                  onChange={(e) => setMLots(e.target.value)}
                  required
                />
              </FormField>

              <FormField
                label={`Open time (${profile.timezone})`}
                htmlFor="m-open"
              >
                <input
                  id="m-open"
                  className={`${inputBaseClass} font-mono`}
                  value={mOpenTime}
                  onChange={(e) => setMOpenTime(e.target.value)}
                  placeholder="YYYY-MM-DD HH:mm"
                  required
                />
              </FormField>
              <FormField
                label="Close time (leave blank if open)"
                htmlFor="m-close"
              >
                <input
                  id="m-close"
                  className={`${inputBaseClass} font-mono`}
                  value={mCloseTime}
                  onChange={(e) => setMCloseTime(e.target.value)}
                  placeholder="YYYY-MM-DD HH:mm"
                />
              </FormField>
              <FormField label="Entry price" htmlFor="m-entry">
                <input
                  id="m-entry"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={mEntry}
                  onChange={(e) => setMEntry(e.target.value)}
                  required
                />
              </FormField>

              <FormField label="Exit price" htmlFor="m-exit">
                <input
                  id="m-exit"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={mExit}
                  onChange={(e) => setMExit(e.target.value)}
                />
              </FormField>
              <FormField label="Stop loss" htmlFor="m-sl">
                <input
                  id="m-sl"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={mSl}
                  onChange={(e) => setMSl(e.target.value)}
                  placeholder="Optional"
                />
              </FormField>
              <FormField label="Take profit" htmlFor="m-tp">
                <input
                  id="m-tp"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={mTp}
                  onChange={(e) => setMTp(e.target.value)}
                  placeholder="Optional"
                />
              </FormField>

              <FormField label="Fees / Commission" htmlFor="m-fees">
                <input
                  id="m-fees"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={mFees}
                  onChange={(e) => setMFees(e.target.value)}
                />
              </FormField>
              <FormField
                label={`Net result (${profile.currency})`}
                htmlFor="m-pnl"
              >
                <input
                  id="m-pnl"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={mPnl}
                  onChange={(e) => setMPnl(e.target.value)}
                  placeholder="Blank if open"
                />
              </FormField>
              <FormField label="Setup tag" htmlFor="m-setup">
                <select
                  id="m-setup"
                  className={inputBaseClass}
                  value={mSetup}
                  onChange={(e) => setMSetup(e.target.value)}
                >
                  <option value="">None</option>
                  {setupTags.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Emotion tag" htmlFor="m-emotion">
                <select
                  id="m-emotion"
                  className={inputBaseClass}
                  value={mEmotion}
                  onChange={(e) => setMEmotion(e.target.value)}
                >
                  <option value="">None</option>
                  {emotionTags.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <FormField label="Notes" htmlFor="m-notes">
              <textarea
                id="m-notes"
                rows={2}
                className={inputBaseClass}
                value={mNotes}
                onChange={(e) => setMNotes(e.target.value)}
                placeholder="Context, setup quality, or discipline observations..."
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save & check rules
              </Button>
            </div>
          </form>
        )}

        {/* 2. Quick Add (One-line open trade) */}
        {addTradeModalTab === "quick" && (
          <form onSubmit={handleQuickSubmit} className="flex flex-col gap-4">
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Log a live open trade in seconds. Add exit price and result later from the Trades table.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <FormField label="Symbol" htmlFor="q-sym">
                <input
                  id="q-sym"
                  className={inputBaseClass}
                  value={qSymbol}
                  onChange={(e) => setQSymbol(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Direction" htmlFor="q-dir">
                <select
                  id="q-dir"
                  className={inputBaseClass}
                  value={qDir}
                  onChange={(e) => setQDir(e.target.value as "Buy" | "Sell")}
                >
                  <option value="Buy">Buy</option>
                  <option value="Sell">Sell</option>
                </select>
              </FormField>
              <FormField label="Lots" htmlFor="q-lots">
                <input
                  id="q-lots"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={qLots}
                  onChange={(e) => setQLots(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Entry" htmlFor="q-entry">
                <input
                  id="q-entry"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={qEntry}
                  onChange={(e) => setQEntry(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Stop loss" htmlFor="q-sl">
                <input
                  id="q-sl"
                  className={`${inputBaseClass} font-mono tabular-nums`}
                  value={qSl}
                  onChange={(e) => setQSl(e.target.value)}
                />
              </FormField>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Log open trade
              </Button>
            </div>
          </form>
        )}

        {/* 3. CSV Import 4-Step Wizard */}
        {addTradeModalTab === "csv" && (
          <div className="flex flex-col gap-4">
            {/* Step indicator */}
            <div className="flex items-center gap-2 text-[12px] font-label font-semibold">
              {[
                { s: 1, label: "1. Upload" },
                { s: 2, label: "2. Map columns" },
                { s: 3, label: "3. Timezone" },
                { s: 4, label: "4. Review & import" },
              ].map((item) => (
                <span
                  key={item.s}
                  className={`px-2.5 py-1 rounded-full ${
                    csvStep === item.s
                      ? "bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                      : "bg-light-surface-container text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant"
                  }`}
                >
                  {item.label}
                </span>
              ))}
            </div>

            {csvStep === 1 && (
              <div className="flex flex-col gap-3">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setCsvDragOver(true);
                  }}
                  onDragLeave={() => setCsvDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setCsvDragOver(false);
                    handleCsvFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                    csvDragOver
                      ? "border-light-primary bg-light-secondary-container/25"
                      : "border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container"
                  }`}
                >
                  <p className="font-label text-[14px] font-semibold">
                    Drop your MT4, MT5, or broker CSV export here
                  </p>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                    MT4/MT5: Account History → Right-click → Save as Report / Export CSV
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <label className="cursor-pointer inline-flex items-center px-4 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-label font-semibold">
                      Choose CSV file
                      <input
                        type="file"
                        accept=".csv,.txt"
                        className="sr-only"
                        onChange={(e) => handleCsvFile(e.target.files?.[0])}
                      />
                    </label>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        downloadTextFile("clearline_sample_trades.csv", SAMPLE_CSV)
                      }
                    >
                      Download sample CSV
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        loadCsvContent(SAMPLE_CSV, "clearline_sample_trades.csv")
                      }
                    >
                      Try sample now
                    </Button>
                  </div>
                </div>

                {importLogs.length > 0 && (
                  <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-3">
                    <p className="font-label text-[12px] font-semibold text-light-on-surface-variant mb-2">
                      Recent imports
                    </p>
                    <ul className="flex flex-col gap-1 text-[12px] font-mono">
                      {importLogs.slice(0, 3).map((log) => (
                        <li
                          key={log.id}
                          className="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        >
                          <span>{log.source}</span>
                          <span>
                            {log.rowCount} added · {log.skippedCount} skipped
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {csvStep === 2 && (
              <div className="flex flex-col gap-3">
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Previewing first {Math.min(10, csvRows.length)} of {csvRows.length} rows from{" "}
                  <strong>{csvFilename}</strong>. Verify column mappings:
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ["symbol", "Symbol *"],
                      ["direction", "Type / Direction *"],
                      ["openTime", "Open time *"],
                      ["closeTime", "Close time"],
                      ["lots", "Lots *"],
                      ["entry", "Entry price *"],
                      ["exit", "Exit price"],
                      ["stopLoss", "Stop loss"],
                      ["pnl", "Profit / Result"],
                      ["ticket", "Broker ticket"],
                    ] as Array<[keyof CsvColumnMapping, string]>
                  ).map(([field, label]) => (
                    <FormField key={field} label={label}>
                      <select
                        className={inputBaseClass}
                        value={csvMapping[field] ?? ""}
                        onChange={(e) =>
                          setCsvMapping((prev) => ({
                            ...prev,
                            [field]: e.target.value || undefined,
                          }))
                        }
                      >
                        <option value="">— Not mapped —</option>
                        {csvHeaders.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  ))}
                </div>

                <div className="overflow-x-auto border border-light-outline-variant rounded-lg max-h-44">
                  <table className="w-full text-left text-[12px] font-mono">
                    <thead className="bg-light-surface-container-low dark:bg-dark-surface-container">
                      <tr>
                        {csvHeaders.map((h) => (
                          <th key={h} className="px-2.5 py-1.5 whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {csvRows.slice(0, 10).map((r, i) => (
                        <tr key={i}>
                          {csvHeaders.map((h) => (
                            <td key={h} className="px-2.5 py-1 whitespace-nowrap">
                              {r[h]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-between">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setCsvStep(1)}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setCsvStep(3)}
                  >
                    Next: Timezone
                  </Button>
                </div>
              </div>
            )}

            {csvStep === 3 && (
              <div className="flex flex-col gap-4">
                <FormField
                  label="CSV export time zone (all times converted & stored in UTC)"
                  htmlFor="csv-tz"
                >
                  <select
                    id="csv-tz"
                    className={inputBaseClass}
                    value={csvTimezone}
                    onChange={(e) => setCsvTimezone(e.target.value)}
                  >
                    <option value="UTC">UTC</option>
                    <option value="America/Los_Angeles">
                      America/Los_Angeles (PST/PDT)
                    </option>
                    <option value="America/New_York">
                      America/New_York (EST/EDT)
                    </option>
                    <option value="Europe/London">Europe/London (GMT/BST)</option>
                    <option value="Europe/Berlin">Europe/Berlin (CET)</option>
                    <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                  </select>
                </FormField>
                <div className="flex justify-between">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setCsvStep(2)}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setCsvStep(4)}
                  >
                    Review import
                  </Button>
                </div>
              </div>
            )}

            {csvStep === 4 && csvPreview && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-positive-container text-on-positive-container">
                    <span className="text-[12px] font-semibold block">
                      To add
                    </span>
                    <span className="font-headline text-[22px] font-bold tabular-nums">
                      {csvPreview.validTrades.length}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-light-surface-container text-light-on-surface">
                    <span className="text-[12px] font-semibold block">
                      Duplicates skipped
                    </span>
                    <span className="font-headline text-[22px] font-bold tabular-nums">
                      {csvPreview.duplicateTrades.length}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-negative-container text-on-negative-container">
                    <span className="text-[12px] font-semibold block">
                      Rows with problems
                    </span>
                    <span className="font-headline text-[22px] font-bold tabular-nums">
                      {csvPreview.problems.length}
                    </span>
                  </div>
                </div>

                {csvPreview.problems.length > 0 && (
                  <div className="flex items-center justify-between gap-2 p-3 rounded border border-negative/30 bg-negative-container/40">
                    <span className="text-[13px]">
                      {csvPreview.problems.length} unreadable row(s) excluded.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        downloadTextFile(
                          "problem_rows.csv",
                          buildProblemRowsCsv(csvPreview.problems)
                        )
                      }
                    >
                      Download problem rows CSV
                    </Button>
                  </div>
                )}

                <div className="flex justify-between">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setCsvStep(3)}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={csvPreview.validTrades.length === 0}
                    onClick={handleConfirmCsvImport}
                  >
                    Confirm & import {csvPreview.validTrades.length} trades
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. Statement Paste */}
        {addTradeModalTab === "statement" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Paste HTML or text rows from your MT4/MT5 account statement. Nothing is saved until you confirm the preview.
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStmtText(SAMPLE_STATEMENT);
                  setStmtPreviewOpen(true);
                }}
              >
                Load sample
              </Button>
            </div>
            <textarea
              rows={5}
              className={`${inputBaseClass} font-mono text-[12px]`}
              value={stmtText}
              onChange={(e) => {
                setStmtText(e.target.value);
                setStmtPreviewOpen(false);
              }}
              placeholder="Paste MT4/MT5 statement rows or HTML table..."
            />
            <div className="flex items-center justify-between gap-3">
              <select
                aria-label="Statement timezone"
                className="rounded border border-light-outline-variant px-3 py-2 text-[13px] bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest"
                value={stmtTz}
                onChange={(e) => setStmtTz(e.target.value)}
              >
                <option value="UTC">UTC</option>
                <option value="America/Los_Angeles">America/Los_Angeles</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
              </select>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStmtPreviewOpen(true)}
                disabled={!stmtText.trim()}
              >
                Parse & preview
              </Button>
            </div>

            {stmtPreview?.preview && (
              <div className="rounded-lg border border-light-outline-variant p-3 flex flex-col gap-3">
                <div className="flex items-center gap-3 text-[13px]">
                  <Badge tone="positive">
                    {stmtPreview.preview.validTrades.length} ready to add
                  </Badge>
                  <Badge tone="neutral">
                    {stmtPreview.preview.duplicateTrades.length} duplicates
                  </Badge>
                  {stmtPreview.preview.problems.length > 0 && (
                    <Badge tone="negative">
                      {stmtPreview.preview.problems.length} problems
                    </Badge>
                  )}
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={stmtPreview.preview.validTrades.length === 0}
                    onClick={handleConfirmStatementImport}
                  >
                    Confirm & save {stmtPreview.preview.validTrades.length} trades
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. Screenshot to Trade (P2) */}
        {addTradeModalTab === "screenshot" && (
          <form
            onSubmit={handleConfirmScreenshot}
            className="flex flex-col gap-3"
          >
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Upload a position screenshot, review the extracted fields, and confirm before saving.
            </p>
            <label className="cursor-pointer rounded-xl border-2 border-dashed border-light-outline-variant p-5 text-center bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label text-[13px] font-semibold block">
                {scrFilename
                  ? `Extracted preview from ${scrFilename}`
                  : "Upload position screenshot (PNG / JPG)"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleScreenshotUpload(e.target.files?.[0])}
              />
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <FormField label="Symbol">
                <input
                  className={inputBaseClass}
                  value={scrSymbol}
                  onChange={(e) => setScrSymbol(e.target.value)}
                />
              </FormField>
              <FormField label="Direction">
                <select
                  className={inputBaseClass}
                  value={scrDir}
                  onChange={(e) => setScrDir(e.target.value as "Buy" | "Sell")}
                >
                  <option value="Buy">Buy</option>
                  <option value="Sell">Sell</option>
                </select>
              </FormField>
              <FormField label="Lots">
                <input
                  className={`${inputBaseClass} font-mono`}
                  value={scrLots}
                  onChange={(e) => setScrLots(e.target.value)}
                />
              </FormField>
              <FormField label="Entry">
                <input
                  className={`${inputBaseClass} font-mono`}
                  value={scrEntry}
                  onChange={(e) => setScrEntry(e.target.value)}
                />
              </FormField>
              <FormField label="Stop loss">
                <input
                  className={`${inputBaseClass} font-mono`}
                  value={scrSl}
                  onChange={(e) => setScrSl(e.target.value)}
                />
              </FormField>
              <FormField label="Result ($)">
                <input
                  className={`${inputBaseClass} font-mono`}
                  value={scrPnl}
                  onChange={(e) => setScrPnl(e.target.value)}
                />
              </FormField>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Confirm & save trade
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
