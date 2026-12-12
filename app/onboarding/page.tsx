"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CandlestickChart } from "lucide-react";
import {
  Button,
  Card,
  FormField,
  inputBaseClass,
} from "@/components/ui";
import { TradeEntryModal } from "@/components/TradeEntryModal";
import { useStore } from "@/lib/store";

export default function OnboardingPage() {
  const router = useRouter();
  const {
    profile,
    updateProfile,
    currentRules,
    saveNewRuleVersion,
    setAddTradeModalOpen,
    setAddTradeModalTab,
    clearTradesForEmptyDemo,
    loadDemoDataset,
  } = useStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Currency & Account size
  const [currency, setCurrency] = useState<"USD" | "EUR" | "GBP">(
    profile.currency
  );
  const [accountSize, setAccountSize] = useState(String(profile.accountSize));
  const [timezone, setTimezone] = useState(profile.timezone);

  // Step 2: Starting rules with PRD defaults (1% risk, 3% daily loss, 3 trades/day)
  const [maxRiskPct, setMaxRiskPct] = useState("1.0");
  const [maxDailyLossPct, setMaxDailyLossPct] = useState("3.0");
  const [maxTradesDay, setMaxTradesDay] = useState("3");

  function handleStep1Next(e: React.FormEvent) {
    e.preventDefault();
    const sizeNum = Number(accountSize);
    updateProfile({
      currency,
      accountSize: Number.isFinite(sizeNum) && sizeNum > 0 ? sizeNum : 25000,
      timezone,
    });
    setStep(2);
  }

  function handleStep2Next(e: React.FormEvent) {
    e.preventDefault();
    saveNewRuleVersion({
      ...currentRules,
      maxRiskPct: Number(maxRiskPct) || 1.0,
      maxRiskEnabled: true,
      maxDailyLossPct: Number(maxDailyLossPct) || 3.0,
      maxDailyLossEnabled: true,
      maxTradesDay: Number(maxTradesDay) || 3,
      maxTradesEnabled: true,
    });
    setStep(3);
  }

  function handleSkipAll() {
    clearTradesForEmptyDemo();
    updateProfile({ onboardingCompleted: true });
    router.push("/dashboard");
  }

  function handleFinish() {
    updateProfile({ onboardingCompleted: true });
    router.push("/dashboard");
  }

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-xl flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-light-primary flex items-center justify-center text-light-on-primary">
              <CandlestickChart className="w-5 h-5" />
            </div>
            <span className="font-headline text-[18px] font-semibold">
              Clearline setup
            </span>
          </div>
          <button
            type="button"
            onClick={handleSkipAll}
            className="font-label text-[13px] font-semibold text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
          >
            Skip for now
          </button>
        </div>

        {/* Progress Bar (ONB-1) */}
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-[12px] font-label font-semibold text-light-on-surface-variant">
            <span>Step {step} of 3</span>
            <span>{Math.round((step / 3) * 100)}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
            <div
              className="h-full bg-light-primary dark:bg-dark-primary transition-all"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>

        <Card>
          {step === 1 && (
            <form onSubmit={handleStep1Next} className="flex flex-col gap-4">
              <div>
                <h1 className="font-headline text-[20px] font-bold">
                  1. Account currency, size & time zone
                </h1>
                <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
                  Used to calculate risk percentages and display times in your local zone.
                </p>
              </div>
              <FormField label="Account currency" htmlFor="onb-cur">
                <select
                  id="onb-cur"
                  className={inputBaseClass}
                  value={currency}
                  onChange={(e) =>
                    setCurrency(e.target.value as "USD" | "EUR" | "GBP")
                  }
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </FormField>
              <FormField label="Account size" htmlFor="onb-size">
                <input
                  id="onb-size"
                  type="number"
                  className={`${inputBaseClass} font-mono`}
                  value={accountSize}
                  onChange={(e) => setAccountSize(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Time zone" htmlFor="onb-tz">
                <select
                  id="onb-tz"
                  className={inputBaseClass}
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  <option value="America/Los_Angeles">
                    America/Los_Angeles (PST)
                  </option>
                  <option value="America/New_York">
                    America/New_York (EST)
                  </option>
                  <option value="Europe/London">Europe/London (GMT)</option>
                  <option value="UTC">UTC</option>
                </select>
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="submit" variant="primary">
                  Continue
                </Button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleStep2Next} className="flex flex-col gap-4">
              <div>
                <h1 className="font-headline text-[20px] font-bold">
                  2. Set your starting rules
                </h1>
                <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
                  Recommended defaults: 1% max risk per trade, 3% daily loss limit, 3 trades per day.
                </p>
              </div>
              <FormField label="Max risk per trade (%)" htmlFor="onb-risk">
                <input
                  id="onb-risk"
                  type="number"
                  step="0.1"
                  className={`${inputBaseClass} font-mono`}
                  value={maxRiskPct}
                  onChange={(e) => setMaxRiskPct(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Max daily loss (%)" htmlFor="onb-dloss">
                <input
                  id="onb-dloss"
                  type="number"
                  step="0.5"
                  className={`${inputBaseClass} font-mono`}
                  value={maxDailyLossPct}
                  onChange={(e) => setMaxDailyLossPct(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Max trades per day" htmlFor="onb-maxtr">
                <input
                  id="onb-maxtr"
                  type="number"
                  step="1"
                  className={`${inputBaseClass} font-mono`}
                  value={maxTradesDay}
                  onChange={(e) => setMaxTradesDay(e.target.value)}
                  required
                />
              </FormField>
              <div className="flex justify-between pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(1)}
                >
                  Back
                </Button>
                <Button type="submit" variant="primary">
                  Save rules & continue
                </Button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-4">
              <div>
                <h1 className="font-headline text-[20px] font-bold">
                  3. Add your trades
                </h1>
                <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
                  Import a broker CSV, paste an MT4/MT5 statement, log one trade by hand, or load sample trades to explore.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Button
                  variant="primary"
                  onClick={() => {
                    setAddTradeModalTab("csv");
                    setAddTradeModalOpen(true);
                  }}
                >
                  Import CSV / Statement
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setAddTradeModalTab("manual");
                    setAddTradeModalOpen(true);
                  }}
                >
                  Add trade by hand
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    loadDemoDataset();
                    handleFinish();
                  }}
                >
                  Load sample dataset
                </Button>
                <Button variant="ghost" onClick={handleSkipAll}>
                  Skip & start empty
                </Button>
              </div>
              <div className="flex justify-between pt-2 border-t border-light-outline-variant">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  Back
                </Button>
                <Button variant="primary" onClick={handleFinish}>
                  Go to dashboard
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
      <TradeEntryModal />
    </div>
  );
}
