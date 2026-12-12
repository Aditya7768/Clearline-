"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Tabs,
  inputBaseClass,
} from "@/components/ui";
import { formatDateTimeInTz, getCurrencySymbol } from "@/lib/format";
import { validateRuleDraft } from "@/lib/rules";
import { SUPPORTED_CURRENCIES } from "@/lib/sentiment";
import { useStore } from "@/lib/store";
import type { RuleVersion } from "@/lib/types";

export default function RulesPage() {
  const { profile, ruleVersions, currentRules, saveNewRuleVersion } =
    useStore();
  const [tab, setTab] = useState<"active" | "history">("active");
  const [draft, setDraft] = useState<RuleVersion>(currentRules);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(currentRules);
  }, [currentRules]);

  const errors = useMemo(() => validateRuleDraft(draft), [draft]);
  const hasErrors = Object.keys(errors).length > 0;

  const isDirty = useMemo(() => {
    return (
      draft.maxRiskPct !== currentRules.maxRiskPct ||
      draft.maxRiskEnabled !== currentRules.maxRiskEnabled ||
      draft.maxDailyLossPct !== currentRules.maxDailyLossPct ||
      draft.maxDailyLossEnabled !== currentRules.maxDailyLossEnabled ||
      draft.maxTradesDay !== currentRules.maxTradesDay ||
      draft.maxTradesEnabled !== currentRules.maxTradesEnabled ||
      draft.sessionStart !== currentRules.sessionStart ||
      draft.sessionEnd !== currentRules.sessionEnd ||
      draft.allowedSessionsEnabled !== currentRules.allowedSessionsEnabled ||
      draft.requireStop !== currentRules.requireStop ||
      draft.cooldownMin !== currentRules.cooldownMin ||
      draft.cooldownEnabled !== currentRules.cooldownEnabled ||
      draft.newsMode !== currentRules.newsMode ||
      draft.newsBufferBeforeMin !== currentRules.newsBufferBeforeMin ||
      draft.newsBufferAfterMin !== currentRules.newsBufferAfterMin ||
      draft.newsImpactFilter !== currentRules.newsImpactFilter ||
      JSON.stringify(draft.newsCurrencyFilter) !==
        JSON.stringify(currentRules.newsCurrencyFilter)
    );
  }, [draft, currentRules]);

  const sym = getCurrencySymbol(profile.currency);

  function handleSave() {
    if (hasErrors || !isDirty) return;
    saveNewRuleVersion(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 4000);
  }

  return (
    <AppShell title="Rules">
      <Card className="pt-2 pb-0">
        <Tabs
          ariaLabel="Rules sections"
          activeKey={tab}
          onChange={(k) => setTab(k as "active" | "history")}
          tabs={[
            { key: "active", label: "Active rules" },
            {
              key: "history",
              label: "History",
              count: ruleVersions.length,
            },
          ]}
        />
      </Card>

      {tab === "active" ? (
        <div className="flex flex-col gap-4">
          {/* News Mode Setting (RUL-10 & NEWS-5: Avoid or Ignore only) */}
          <Card className="flex flex-col gap-3">
            <header>
              <h2 className="font-headline text-[18px] font-semibold">
                News mode
              </h2>
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Choose how scheduled high-impact economic releases interact with your discipline checks. Clearline warns and records; it never blocks broker orders.
              </p>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`cursor-pointer rounded-lg border p-3.5 flex items-start gap-2.5 transition-colors ${
                  draft.newsMode === "avoid"
                    ? "border-light-primary bg-light-secondary-container/30 dark:border-dark-primary dark:bg-dark-secondary-container/30"
                    : "border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low"
                }`}
              >
                <input
                  type="radio"
                  name="news-mode"
                  value="avoid"
                  checked={draft.newsMode === "avoid"}
                  onChange={() =>
                    setDraft((d) => ({ ...d, newsMode: "avoid" }))
                  }
                  className="mt-0.5"
                />
                <span>
                  <span className="font-label text-[14px] font-semibold block">
                    Avoid
                  </span>
                  <span className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Turns dashboard banner amber during news windows and flags trades opened inside the buffer as &ldquo;Traded near news&rdquo;.
                  </span>
                </span>
              </label>

              <label
                className={`cursor-pointer rounded-lg border p-3.5 flex items-start gap-2.5 transition-colors ${
                  draft.newsMode === "ignore"
                    ? "border-light-primary bg-light-secondary-container/30 dark:border-dark-primary dark:bg-dark-secondary-container/30"
                    : "border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low"
                }`}
              >
                <input
                  type="radio"
                  name="news-mode"
                  value="ignore"
                  checked={draft.newsMode === "ignore"}
                  onChange={() =>
                    setDraft((d) => ({ ...d, newsMode: "ignore" }))
                  }
                  className="mt-0.5"
                />
                <span>
                  <span className="font-label text-[14px] font-semibold block">
                    Ignore (default)
                  </span>
                  <span className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    News events still appear in your calendar and journal context, without flagging trades as rule breaks.
                  </span>
                </span>
              </label>
            </div>

            {draft.newsMode === "avoid" && (
              <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="buf-before"
                    className="font-label text-[12px] font-semibold text-light-on-surface-variant block mb-1"
                  >
                    Buffer before release (min)
                  </label>
                  <input
                    id="buf-before"
                    type="number"
                    className={`${inputBaseClass} font-mono`}
                    value={draft.newsBufferBeforeMin}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        newsBufferBeforeMin: Number(e.target.value),
                      }))
                    }
                  />
                  {errors.newsBufferBeforeMin && (
                    <p className="text-[12px] text-negative mt-1">
                      {errors.newsBufferBeforeMin}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="buf-after"
                    className="font-label text-[12px] font-semibold text-light-on-surface-variant block mb-1"
                  >
                    Buffer after release (min)
                  </label>
                  <input
                    id="buf-after"
                    type="number"
                    className={`${inputBaseClass} font-mono`}
                    value={draft.newsBufferAfterMin}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        newsBufferAfterMin: Number(e.target.value),
                      }))
                    }
                  />
                  {errors.newsBufferAfterMin && (
                    <p className="text-[12px] text-negative mt-1">
                      {errors.newsBufferAfterMin}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="news-impact-filter"
                    className="font-label text-[12px] font-semibold text-light-on-surface-variant block mb-1"
                  >
                    Impact level
                  </label>
                  <select
                    id="news-impact-filter"
                    className={inputBaseClass}
                    value={draft.newsImpactFilter}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        newsImpactFilter: e.target.value as "high" | "medium",
                      }))
                    }
                  >
                    <option value="high">High impact only</option>
                    <option value="medium">Medium + High impact</option>
                  </select>
                </div>
                <div className="sm:col-span-3 flex flex-wrap items-center gap-2">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant mr-1">
                    Currencies:
                  </span>
                  {SUPPORTED_CURRENCIES.map((c) => {
                    const checked = draft.newsCurrencyFilter.includes(c);
                    return (
                      <label
                        key={c}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant text-[12px] font-mono cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...draft.newsCurrencyFilter, c]
                              : draft.newsCurrencyFilter.filter((x) => x !== c);
                            setDraft((d) => ({
                              ...d,
                              newsCurrencyFilter: next,
                            }));
                          }}
                        />
                        {c}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* Six Core Rule Cards (RUL-1, RUL-2, RUL-3) */}
          <section aria-label="Rule limits" className="flex flex-col gap-3">
            {/* 1. Max risk per trade */}
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Enable max risk per trade"
                    checked={draft.maxRiskEnabled}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        maxRiskEnabled: e.target.checked,
                      }))
                    }
                  />
                  <h3 className="font-title text-[15px] font-semibold">
                    Max risk per trade
                  </h3>
                </div>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Flags any trade where stop-loss risk exceeds this percentage of your account.
                </p>
                <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary tabular-nums">
                  {Number.isFinite(draft.maxRiskPct)
                    ? `${draft.maxRiskPct.toFixed(1)}% of your ${sym}${profile.accountSize.toLocaleString()} account is ${sym}${((profile.accountSize * draft.maxRiskPct) / 100).toFixed(2)}`
                    : "Enter a percentage"}
                </p>
                {errors.maxRiskPct && (
                  <p className="text-[12px] text-negative">
                    {errors.maxRiskPct}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  aria-label="Max risk percent"
                  type="number"
                  step="0.1"
                  disabled={!draft.maxRiskEnabled}
                  value={Number.isNaN(draft.maxRiskPct) ? "" : draft.maxRiskPct}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      maxRiskPct:
                        e.target.value === "" ? NaN : Number(e.target.value),
                    }))
                  }
                  className="w-24 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-mono text-[13px] text-right tabular-nums"
                />
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  %
                </span>
              </div>
            </Card>

            {/* 2. Max daily loss */}
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Enable max daily loss"
                    checked={draft.maxDailyLossEnabled}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        maxDailyLossEnabled: e.target.checked,
                      }))
                    }
                  />
                  <h3 className="font-title text-[15px] font-semibold">
                    Max daily loss
                  </h3>
                </div>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Switches your dashboard banner to &ldquo;Stop trading for today&rdquo; when reached.
                </p>
                <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary tabular-nums">
                  {Number.isFinite(draft.maxDailyLossPct)
                    ? `${draft.maxDailyLossPct.toFixed(1)}% of your ${sym}${profile.accountSize.toLocaleString()} account is ${sym}${((profile.accountSize * draft.maxDailyLossPct) / 100).toFixed(2)}`
                    : "Enter a percentage"}
                </p>
                {errors.maxDailyLossPct && (
                  <p className="text-[12px] text-negative">
                    {errors.maxDailyLossPct}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  aria-label="Max daily loss percent"
                  type="number"
                  step="0.5"
                  disabled={!draft.maxDailyLossEnabled}
                  value={
                    Number.isNaN(draft.maxDailyLossPct)
                      ? ""
                      : draft.maxDailyLossPct
                  }
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      maxDailyLossPct:
                        e.target.value === "" ? NaN : Number(e.target.value),
                    }))
                  }
                  className="w-24 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-mono text-[13px] text-right tabular-nums"
                />
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  %
                </span>
              </div>
            </Card>

            {/* 3. Max trades per day */}
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Enable max trades per day"
                    checked={draft.maxTradesEnabled}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        maxTradesEnabled: e.target.checked,
                      }))
                    }
                  />
                  <h3 className="font-title text-[15px] font-semibold">
                    Max trades per day
                  </h3>
                </div>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Stops overtrading by flagging any trade opened after this daily count.
                </p>
                {errors.maxTradesDay && (
                  <p className="text-[12px] text-negative">
                    {errors.maxTradesDay}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  aria-label="Max trades per day"
                  type="number"
                  step="1"
                  disabled={!draft.maxTradesEnabled}
                  value={
                    Number.isNaN(draft.maxTradesDay) ? "" : draft.maxTradesDay
                  }
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      maxTradesDay:
                        e.target.value === "" ? NaN : Number(e.target.value),
                    }))
                  }
                  className="w-24 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-mono text-[13px] text-right tabular-nums"
                />
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  trades
                </span>
              </div>
            </Card>

            {/* 4. Allowed trading sessions */}
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Enable allowed trading sessions"
                    checked={draft.allowedSessionsEnabled}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        allowedSessionsEnabled: e.target.checked,
                      }))
                    }
                  />
                  <h3 className="font-title text-[15px] font-semibold">
                    Allowed trading sessions
                  </h3>
                </div>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Flags trades opened outside your planned market hours ({profile.timezone}).
                </p>
                {(errors.sessionStart || errors.sessionEnd) && (
                  <p className="text-[12px] text-negative">
                    {errors.sessionStart || errors.sessionEnd}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="time"
                  aria-label="Session start"
                  disabled={!draft.allowedSessionsEnabled}
                  value={draft.sessionStart}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, sessionStart: e.target.value }))
                  }
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-2 font-mono text-[13px] tabular-nums"
                />
                <span className="text-[13px] text-light-on-surface-variant">
                  to
                </span>
                <input
                  type="time"
                  aria-label="Session end"
                  disabled={!draft.allowedSessionsEnabled}
                  value={draft.sessionEnd}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, sessionEnd: e.target.value }))
                  }
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-2 font-mono text-[13px] tabular-nums"
                />
              </div>
            </Card>

            {/* 5. Require stop loss */}
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-[15px] font-semibold">
                  Require a stop loss
                </h3>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Flags any trade imported or added without a protective stop loss.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Require a stop loss"
                checked={draft.requireStop}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, requireStop: e.target.checked }))
                }
                className="w-5 h-5"
              />
            </Card>

            {/* 6. Cool-down after a loss */}
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Enable cool-down after a loss"
                    checked={draft.cooldownEnabled}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        cooldownEnabled: e.target.checked,
                      }))
                    }
                  />
                  <h3 className="font-title text-[15px] font-semibold">
                    Cool-down after a loss
                  </h3>
                </div>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Helps prevent revenge trading by flagging entries opened too soon after a loss.
                </p>
                {errors.cooldownMin && (
                  <p className="text-[12px] text-negative">
                    {errors.cooldownMin}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  aria-label="Cool-down minutes"
                  type="number"
                  step="5"
                  disabled={!draft.cooldownEnabled}
                  value={
                    Number.isNaN(draft.cooldownMin) ? "" : draft.cooldownMin
                  }
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      cooldownMin:
                        e.target.value === "" ? NaN : Number(e.target.value),
                    }))
                  }
                  className="w-24 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-mono text-[13px] text-right tabular-nums"
                />
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                  min
                </span>
              </div>
            </Card>
          </section>

          {/* Save Bar (RUL-4) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p
              className={`font-body text-[13px] ${
                savedNotice
                  ? "text-positive dark:text-emerald-400 font-semibold"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
              }`}
            >
              {savedNotice
                ? "Saved. New rules apply to trades from now on. Past trades keep the rules that were active then."
                : "New rules apply to trades from now on. Past trades keep the rules that were active then."}
            </p>
            <Button
              type="button"
              variant="primary"
              disabled={!isDirty || hasErrors}
              onClick={handleSave}
            >
              Save rules
            </Button>
          </div>
        </div>
      ) : (
        <Card noPadding className="overflow-hidden">
          <DataTable
            headers={
              <>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Active from
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Max risk
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Daily loss
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Max trades
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Session
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  Cool-down
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-light-on-surface-variant">
                  News mode
                </th>
              </>
            }
          >
            {[...ruleVersions]
              .sort((a, b) => b.activeFrom.localeCompare(a.activeFrom))
              .map((rv, idx) => (
                <tr key={rv.id}>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {formatDateTimeInTz(rv.activeFrom, profile.timezone)}{" "}
                    {idx === 0 && <Badge tone="positive">Current</Badge>}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {rv.maxRiskEnabled ? `${rv.maxRiskPct.toFixed(1)}%` : "Off"}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {rv.maxDailyLossEnabled
                      ? `${rv.maxDailyLossPct.toFixed(1)}%`
                      : "Off"}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {rv.maxTradesEnabled ? rv.maxTradesDay : "Off"}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {rv.allowedSessionsEnabled
                      ? `${rv.sessionStart}–${rv.sessionEnd}`
                      : "Off"}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                    {rv.cooldownEnabled ? `${rv.cooldownMin} min` : "Off"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={rv.newsMode === "avoid" ? "warning" : "neutral"}
                    >
                      {rv.newsMode === "avoid" ? "Avoid" : "Ignore"}
                    </Badge>
                  </td>
                </tr>
              ))}
          </DataTable>
        </Card>
      )}
    </AppShell>
  );
}
