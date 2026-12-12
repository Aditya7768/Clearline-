"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CandlestickChart,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Moon,
  Newspaper,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Table2,
} from "lucide-react";
import { TradeEntryModal } from "@/components/TradeEntryModal";
import { Button, ToastStack } from "@/components/ui";
import { getCurrencySymbol } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { DateRangePreset } from "@/lib/types";

export function AppShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    hydrated,
    isAuthenticated,
    darkMode,
    toggleDarkMode,
    profile,
    activeTrades,
    dateRange,
    setDateRange,
    customStartDate,
    customEndDate,
    setCustomStartDate,
    setCustomEndDate,
    setAddTradeModalOpen,
    setAddTradeModalTab,
    signOut,
    toasts,
    dismissToast,
  } = useStore();

  const [menuOpen, setMenuOpen] = useState(false);

  // AUTH-2: Protected routes redirect to /login when signed out
  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hydrated, isAuthenticated, router]);

  const latestTradeId = activeTrades[0]?.id;
  const journalHref = latestTradeId ? `/trades/${latestTradeId}` : "/journal";

  const navItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/trading", label: "Trading", icon: CandlestickChart },
    { href: "/trades", label: "Trades", icon: Table2 },
    {
      href: journalHref,
      matchPrefix: "/trades/",
      altMatch: "/journal",
      label: "Journal",
      icon: BookOpen,
    },
    { href: "/rules", label: "Rules", icon: ShieldCheck },
    { href: "/news", label: "News", icon: Newspaper },
    { href: "/reviews", label: "Reviews", icon: FileBarChart },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  const isNavActive = (item: (typeof navItems)[number]) => {
    if (item.label === "Trades") {
      return pathname === "/trades";
    }
    if (item.label === "Journal") {
      return pathname === "/journal" || pathname.startsWith("/trades/");
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const initials = (profile.name || "Trader")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const curSym = getCurrencySymbol(profile.currency);

  if (!hydrated || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
        <p className="font-body text-[14px] text-light-on-surface-variant">
          Loading Clearline...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Desktop Sidebar (240px fixed, SHELL-1) */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:shrink-0 md:min-h-screen bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant">
        {/* Brand Logo */}
        <Link
          href="/dashboard"
          className="h-16 px-5 flex items-center gap-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant"
        >
          <div className="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary flex items-center justify-center text-light-on-primary dark:text-dark-on-primary">
            <CandlestickChart className="w-5 h-5" aria-hidden="true" />
          </div>
          <span className="font-headline text-[18px] font-semibold tracking-tight">
            Clearline
          </span>
        </Link>

        {/* Primary Navigation */}
        <nav aria-label="Primary" className="flex-1 p-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const active = isNavActive(item);
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded font-label text-[14px] font-semibold transition-colors ${
                  active
                    ? "bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Account Footer (Free plan only per PRD) */}
        <div className="p-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-label text-[14px] font-semibold truncate">
                {profile.name}
              </p>
              <p className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {curSym}
                {profile.accountSize.toLocaleString("en-US")} {profile.currency}
              </p>
            </div>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[12px] font-semibold">
              Free
            </span>
          </div>
        </div>
      </aside>

      {/* Main Shell */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 md:pb-0">
        {/* Top Bar (64px, SHELL-2) */}
        <header className="min-h-16 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-headline text-[24px] leading-8 font-bold tracking-[-0.25px]">
              {title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Shared Date Range Picker */}
            <label className="sr-only" htmlFor="topbar-date-range">
              Date range
            </label>
            <select
              id="topbar-date-range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
              className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded px-2.5 py-2 font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="all">All time</option>
              <option value="custom">Custom range</option>
            </select>

            {dateRange === "custom" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Custom start date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded px-2 py-1.5 font-mono text-[12px]"
                />
                <span className="text-[12px] text-light-on-surface-variant">
                  –
                </span>
                <input
                  type="date"
                  aria-label="Custom end date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded px-2 py-1.5 font-mono text-[12px]"
                />
              </div>
            )}

            {/* Add trade button (SHELL-2) */}
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => {
                setAddTradeModalTab("manual");
                setAddTradeModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add trade</span>
            </Button>

            {/* Dark Mode Toggle (SHELL-6) */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="w-9 h-9 rounded-full border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="Account menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="w-9 h-9 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center font-label text-[12px] font-semibold cursor-pointer"
              >
                {initials}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-xl py-1.5 z-40">
                  <div className="px-3 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <p className="font-label text-[13px] font-semibold truncate">
                      {profile.name}
                    </p>
                    <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                      {profile.email}
                    </p>
                  </div>
                  <Link
                    href="/onboarding"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-[13px] hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high"
                  >
                    <Sparkles className="w-4 h-4" />
                    Setup wizard
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-[13px] hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high"
                  >
                    <Settings className="w-4 h-4" />
                    Settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      signOut();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-[13px] text-negative dark:text-red-400 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="w-full max-w-[1200px] mx-auto p-4 md:p-6 flex flex-col gap-4 flex-1">
          {children}

          {/* Disclaimer Footer (Section 5 & Section 13) */}
          <footer className="mt-auto pt-4 pb-4 text-center border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Clearline is for educational and informational discipline tracking only. Not financial advice, and not a recommendation to buy or sell.
            </p>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (<768px, SHELL-3 with >= 44px tap targets) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-5 h-16"
      >
        {[
          { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
          { href: "/trades", label: "Trades", icon: Table2 },
          { href: journalHref, label: "Journal", icon: BookOpen },
          { href: "/rules", label: "Rules", icon: ShieldCheck },
          { href: "/news", label: "News", icon: Newspaper },
        ].map((item) => {
          const active =
            item.label === "Journal"
              ? pathname === "/journal" || pathname.startsWith("/trades/")
              : pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                active
                  ? "text-light-primary dark:text-dark-primary"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="font-label text-[11px] font-semibold">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <TradeEntryModal />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
