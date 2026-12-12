"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  inputBaseClass,
} from "@/components/ui";
import {
  formatDateTimeInTz,
  formatDurationMinutes,
  formatMoney,
  formatR,
} from "@/lib/format";
import { useStore } from "@/lib/store";

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const maxW = 1200;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function TradeJournalPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    profile,
    activeTrades,
    tags,
    currentRules,
    newsEvents,
    headlines,
    updateTrade,
    cloneTrade,
    addTag,
    addTradeScreenshot,
    removeTradeScreenshot,
  } = useStore();

  const currentIndex = activeTrades.findIndex((t) => t.id === params.id);
  const trade = currentIndex >= 0 ? activeTrades[currentIndex] : null;
  const prevTrade =
    currentIndex >= 0 && currentIndex < activeTrades.length - 1
      ? activeTrades[currentIndex + 1]
      : null;
  const nextTrade = currentIndex > 0 ? activeTrades[currentIndex - 1] : null;

  const setupTags = tags.filter((t) => t.kind === "setup");
  const emotionTags = tags.filter((t) => t.kind === "emotion");

  const [notes, setNotes] = useState(trade?.notes ?? "");
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [newSetupInput, setNewSetupInput] = useState("");
  const [addingSetup, setAddingSetup] = useState(false);
  const [newEmotionInput, setNewEmotionInput] = useState("");
  const [addingEmotion, setAddingEmotion] = useState(false);
  const [uploadError, setUploadError] = useState<{
    kind: "before" | "after";
    file: File;
    message: string;
  } | null>(null);

  const notesRef = useRef(notes);
  const tradeIdRef = useRef(trade?.id ?? null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    setNotes(trade?.notes ?? "");
    setSaveState("saved");
    notesRef.current = trade?.notes ?? "";
    tradeIdRef.current = trade?.id ?? null;
    dirtyRef.current = false;
  }, [trade?.id, trade?.notes]);

  // Debounced auto-save for notes (JRN-5)
  useEffect(() => {
    if (!trade || !dirtyRef.current) return;
    setSaveState("saving");
    const timer = setTimeout(() => {
      updateTrade(trade.id, { notes });
      dirtyRef.current = false;
      setSaveState("saved");
    }, 450);
    return () => clearTimeout(timer);
  }, [notes, trade, updateTrade]);

  // Save unsaved notes on unmount / route change (JRN-5)
  useEffect(() => {
    return () => {
      if (dirtyRef.current && tradeIdRef.current) {
        updateTrade(tradeIdRef.current, { notes: notesRef.current });
      }
    };
  }, [updateTrade]);

  // News context near this trade (NEWS-11)
  const newsContext = useMemo(() => {
    if (!trade) return { nearbyEvents: [], priorHeadlines: [] };
    const openMs = new Date(trade.openTime).getTime();
    const beforeMs = currentRules.newsBufferBeforeMin * 60000;
    const afterMs = currentRules.newsBufferAfterMin * 60000;

    const nearbyEvents = newsEvents
      .map((ev) => {
        const diffMin = Math.round(
          (openMs - new Date(ev.scheduledAt).getTime()) / 60000
        );
        const evMs = new Date(ev.scheduledAt).getTime();
        const inBuffer = openMs >= evMs - beforeMs && openMs <= evMs + afterMs;
        return { ev, diffMin, inBuffer };
      })
      .filter((x) => x.inBuffer || Math.abs(x.diffMin) <= 90)
      .sort((a, b) => Math.abs(a.diffMin) - Math.abs(b.diffMin));

    const priorHeadlines = headlines
      .map((h) => {
        const minsBefore = Math.round(
          (openMs - new Date(h.publishedAt).getTime()) / 60000
        );
        return { h, minsBefore };
      })
      .filter((x) => x.minsBefore >= 0 && x.minsBefore <= 60)
      .slice(0, 4);

    return { nearbyEvents, priorHeadlines };
  }, [trade, newsEvents, headlines, currentRules]);

  if (!trade) {
    return (
      <AppShell title="Journal">
        <EmptyState
          title="Trade not found"
          description="This trade may have been deleted or does not exist."
          action={
            <Button variant="primary" onClick={() => router.push("/trades")}>
              Back to all trades
            </Button>
          }
        />
      </AppShell>
    );
  }

  const beforeShot = trade.screenshots?.find((s) => s.kind === "before");
  const afterShot = trade.screenshots?.find((s) => s.kind === "after");

  async function handleScreenshotUpload(
    kind: "before" | "after",
    file: File | undefined
  ) {
    if (!file || !trade) return;
    setUploadError(null);
    try {
      const resized = await resizeImageToDataUrl(file);
      addTradeScreenshot(trade.id, kind, resized);
    } catch (err) {
      setUploadError({
        kind,
        file,
        message:
          err instanceof Error ? err.message : "Failed to process image.",
      });
    }
  }

  return (
    <AppShell title="Journal">
      {/* Top Trade Navigation Bar (JRN-6) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/trades"
            className="inline-flex items-center gap-1 font-label text-[13px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            All trades
          </Link>
          <span className="text-light-outline-variant">/</span>
          <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
            {trade.ticket ? `Ticket #${trade.ticket}` : trade.id}
          </span>
          <Badge tone="neutral">{trade.entryMethod}</Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const cloned = cloneTrade(trade.id);
              if (cloned) router.push(`/trades/${cloned.id}`);
            }}
          >
            <Copy className="w-3.5 h-3.5" />
            Clone
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!prevTrade}
            onClick={() => prevTrade && router.push(`/trades/${prevTrade.id}`)}
          >
            <ChevronLeft className="w-4 h-4" />
            Previous trade
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!nextTrade}
            onClick={() => nextTrade && router.push(`/trades/${nextTrade.id}`)}
          >
            Next trade
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Two Columns (60% / 40%) */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start">
        {/* Left Column (60%) */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          {/* Header & Read-only Facts Table (JRN-1) */}
          <Card className="flex flex-col gap-4">
            <header className="flex flex-wrap items-baseline justify-between gap-3 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="font-headline text-[24px] font-bold">
                  {trade.symbol}
                </h2>
                <span
                  className={`font-label text-[14px] font-semibold ${
                    trade.direction === "Buy"
                      ? "text-positive dark:text-emerald-400"
                      : "text-negative dark:text-red-400"
                  }`}
                >
                  {trade.direction}
                </span>
                <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                  {formatDateTimeInTz(trade.openTime, profile.timezone)}
                </span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span
                  className={`font-headline text-[24px] font-bold tabular-nums ${
                    (trade.pnl ?? 0) >= 0
                      ? "text-positive dark:text-emerald-400"
                      : "text-negative dark:text-red-400"
                  }`}
                >
                  {trade.pnl !== null
                    ? formatMoney(trade.pnl, profile.currency)
                    : "Open"}
                </span>
                <span
                  className={`font-mono text-[12px] tabular-nums ${
                    (trade.rMultiple ?? 0) >= 0
                      ? "text-positive dark:text-emerald-400"
                      : "text-negative dark:text-red-400"
                  }`}
                >
                  {formatR(trade.rMultiple)}
                </span>
              </div>
            </header>

            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div>
                <dt className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Entry price
                </dt>
                <dd className="font-mono text-[13px] tabular-nums mt-0.5">
                  {trade.entry}
                </dd>
              </div>
              <div>
                <dt className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Exit price
                </dt>
                <dd className="font-mono text-[13px] tabular-nums mt-0.5">
                  {trade.exit ?? "Open"}
                </dd>
              </div>
              <div>
                <dt className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Stop loss
                </dt>
                <dd className="font-mono text-[13px] tabular-nums mt-0.5">
                  {trade.stopLoss ?? "None"}
                </dd>
              </div>
              <div>
                <dt className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Lots
                </dt>
                <dd className="font-mono text-[13px] tabular-nums mt-0.5">
                  {trade.lots.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Risk %
                </dt>
                <dd
                  className={`font-mono text-[13px] tabular-nums mt-0.5 ${
                    trade.brokeRules.some((b) => b.code === "max_risk")
                      ? "text-negative font-semibold"
                      : ""
                  }`}
                >
                  {trade.riskPct !== null ? `${trade.riskPct.toFixed(2)}%` : "—"}
                </dd>
              </div>
              <div>
                <dt className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Duration
                </dt>
                <dd className="font-mono text-[13px] tabular-nums mt-0.5">
                  {formatDurationMinutes(trade.openTime, trade.closeTime)}
                </dd>
              </div>
            </dl>
          </Card>

          {/* Chart Screenshots (JRN-7) */}
          <Card className="flex flex-col gap-3">
            <h3 className="font-headline text-[18px] font-semibold">
              Chart screenshots
            </h3>
            {uploadError && (
              <div className="p-3 rounded-lg bg-negative-container text-on-negative-container flex items-center justify-between gap-2 text-[13px]">
                <span>{uploadError.message}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    handleScreenshotUpload(uploadError.kind, uploadError.file)
                  }
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </Button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(["before", "after"] as const).map((kind) => {
                const shot = kind === "before" ? beforeShot : afterShot;
                return (
                  <div key={kind} className="flex flex-col gap-1.5">
                    <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                      {kind === "before" ? "Before entry" : "After exit"}
                    </span>
                    {shot ? (
                      <div className="relative group rounded-lg overflow-hidden border border-light-outline-variant">
                        <img
                          src={shot.url}
                          alt={`${kind} chart screenshot`}
                          className="w-full aspect-video object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeTradeScreenshot(trade.id, shot.id)}
                          aria-label={`Remove ${kind} screenshot`}
                          className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <label className="w-full aspect-video rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container flex flex-col items-center justify-center gap-1.5 text-light-on-surface-variant cursor-pointer transition-colors">
                        <ImagePlus className="w-6 h-6" aria-hidden="true" />
                        <span className="font-label text-[12px] font-semibold">
                          Upload {kind} screenshot
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) =>
                            handleScreenshotUpload(kind, e.target.files?.[0])
                          }
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* News & Market Context (NEWS-11) */}
          <Card className="flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-[18px] font-semibold">
                News & market context
              </h3>
              {trade.nearNews && (
                <Badge tone="warning">Opened during a news window</Badge>
              )}
            </header>

            {newsContext.nearbyEvents.length === 0 &&
            newsContext.priorHeadlines.length === 0 ? (
              <p className="font-body text-[14px] text-light-on-surface-variant">
                No scheduled economic releases within the buffer or headlines in the hour before this trade.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {newsContext.nearbyEvents.map(({ ev, diffMin }) => (
                  <div
                    key={ev.id}
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container p-3 text-[13px] flex flex-wrap justify-between gap-2"
                  >
                    <span>
                      <strong>
                        {ev.currency} {ev.event}
                      </strong>{" "}
                      ({ev.impact} impact)
                    </span>
                    <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                      {diffMin >= 0
                        ? `${diffMin} min after release`
                        : `${Math.abs(diffMin)} min before release`}
                    </span>
                  </div>
                ))}
                {newsContext.priorHeadlines.map(({ h, minsBefore }) => (
                  <div
                    key={h.id}
                    className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-2 flex justify-between gap-3 text-[13px]"
                  >
                    <span>{h.title}</span>
                    <span className="font-mono text-[12px] text-light-on-surface-variant shrink-0 tabular-nums">
                      {minsBefore}m before
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column (40%) */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          {/* Rule Check Card (JRN-2) */}
          <Card className="flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-[18px] font-semibold">
                Rule check
              </h3>
              {trade.brokeRules.length === 0 ? (
                <Badge tone="positive">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Within rules
                </Badge>
              ) : (
                <Badge tone="negative">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {trade.brokeRules.length} rule break
                  {trade.brokeRules.length > 1 ? "s" : ""}
                </Badge>
              )}
            </header>

            {trade.brokeRules.length === 0 ? (
              <p className="font-body text-[14px] text-light-on-surface-variant">
                This trade stayed inside every rule that was active when it opened.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {trade.brokeRules.map((b) => (
                  <li
                    key={b.code}
                    className="rounded-lg bg-negative-container/40 border border-negative/25 p-3 flex flex-col gap-1"
                  >
                    <span className="font-label text-[12px] font-semibold text-on-negative-container dark:text-red-300">
                      {b.label}
                    </span>
                    <span className="font-body text-[13px] text-light-on-surface dark:text-dark-on-surface">
                      {b.explanation}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Plan, Tags & Auto-Saving Notes (JRN-3, JRN-4, JRN-5) */}
          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div>
                <span className="font-label text-[14px] font-semibold block">
                  Did you follow your plan?
                </span>
                <span className="font-body text-[12px] text-light-on-surface-variant">
                  Self-review before tagging
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(trade.followedPlan)}
                aria-label="Did you follow your plan?"
                onClick={() =>
                  updateTrade(trade.id, { followedPlan: !trade.followedPlan })
                }
                className={`w-11 h-6 rounded-full border relative transition-colors cursor-pointer ${
                  trade.followedPlan
                    ? "bg-positive border-positive"
                    : "bg-light-surface-container-highest dark:bg-dark-surface-container-highest border-light-outline-variant"
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full transition-transform ${
                    trade.followedPlan
                      ? "translate-x-6 bg-white"
                      : "translate-x-1 bg-light-on-surface-variant"
                  }`}
                />
              </button>
            </div>

            {/* Setup Tag */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="j-setup"
                  className="font-label text-[12px] font-semibold text-light-on-surface-variant"
                >
                  Setup tag
                </label>
                <button
                  type="button"
                  onClick={() => setAddingSetup((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[12px] font-label font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> New tag
                </button>
              </div>
              {addingSetup && (
                <div className="flex gap-2">
                  <input
                    className={inputBaseClass}
                    placeholder="New setup name..."
                    value={newSetupInput}
                    onChange={(e) => setNewSetupInput(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      if (!newSetupInput.trim()) return;
                      addTag("setup", newSetupInput);
                      updateTrade(trade.id, { setupTag: newSetupInput.trim() });
                      setNewSetupInput("");
                      setAddingSetup(false);
                    }}
                  >
                    Add
                  </Button>
                </div>
              )}
              <select
                id="j-setup"
                className={inputBaseClass}
                value={trade.setupTag ?? ""}
                onChange={(e) =>
                  updateTrade(trade.id, { setupTag: e.target.value || null })
                }
              >
                <option value="">Untagged</option>
                {setupTags.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Emotion Tag */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="j-emotion"
                  className="font-label text-[12px] font-semibold text-light-on-surface-variant"
                >
                  Emotion tag
                </label>
                <button
                  type="button"
                  onClick={() => setAddingEmotion((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[12px] font-label font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> New emotion
                </button>
              </div>
              {addingEmotion && (
                <div className="flex gap-2">
                  <input
                    className={inputBaseClass}
                    placeholder="New emotion tag..."
                    value={newEmotionInput}
                    onChange={(e) => setNewEmotionInput(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      if (!newEmotionInput.trim()) return;
                      addTag("emotion", newEmotionInput);
                      updateTrade(trade.id, {
                        emotionTag: newEmotionInput.trim(),
                      });
                      setNewEmotionInput("");
                      setAddingEmotion(false);
                    }}
                  >
                    Add
                  </Button>
                </div>
              )}
              <select
                id="j-emotion"
                className={inputBaseClass}
                value={trade.emotionTag ?? ""}
                onChange={(e) =>
                  updateTrade(trade.id, { emotionTag: e.target.value || null })
                }
              >
                <option value="">Untagged</option>
                {emotionTags.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Notes with Auto-save (JRN-5) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="journal-notes"
                  className="font-label text-[12px] font-semibold text-light-on-surface-variant"
                >
                  Notes
                </label>
                <span
                  className={`font-label text-[12px] font-semibold ${
                    saveState === "saving"
                      ? "text-warning"
                      : "text-positive dark:text-emerald-400"
                  }`}
                >
                  {saveState === "saving" ? "Saving..." : "Saved"}
                </span>
              </div>
              <textarea
                id="journal-notes"
                rows={5}
                className={inputBaseClass}
                value={notes}
                onChange={(e) => {
                  dirtyRef.current = true;
                  notesRef.current = e.target.value;
                  setNotes(e.target.value);
                }}
                placeholder="Write what happened, why you entered, and whether you followed your plan..."
              />
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
