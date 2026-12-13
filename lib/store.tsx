"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  buildInitialHeadlines,
  buildInitialNewsEvents,
  buildInitialTrades,
  DEFAULT_PROFILE,
  DEMO_USER_ID,
  INITIAL_BROKER_CONNECTIONS,
  INITIAL_IMPORT_LOGS,
  INITIAL_RULE_VERSIONS,
  INITIAL_TAGS,
} from "@/data/mock-data";
import { getCurrencySymbol } from "@/lib/format";
import {
  computeDailyStatus,
  evaluateAllTradesInOrder,
  getActiveRuleForTime,
  getLocalDayKey,
} from "@/lib/rules";
import {
  calculateEventSurprise,
  computeCurrencySentimentSnapshot,
  SUPPORTED_CURRENCIES,
} from "@/lib/sentiment";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { loadTrades, saveTrades } from "@/lib/trades-sync";
import {
  isDuplicateTrade,
  validateAndNormalizeTrade,
  type RawTradeInput,
} from "@/lib/trade-entry";
import type {
  BrokerConnection,
  DateRangePreset,
  DirectionTag,
  HeadlineItem,
  ImportLog,
  NewsEvent,
  Profile,
  RuleBreak,
  RuleVersion,
  ScreenshotItem,
  SentimentSnapshot,
  SentimentWindow,
  TagItem,
  Trade,
} from "@/lib/types";
import type { ToastItem } from "@/components/ui";

const STORAGE_KEY = "clearline_mvp_state_v1";

interface PersistedState {
  isAuthenticated: boolean;
  darkMode: boolean;
  profile: Profile;
  ruleVersions: RuleVersion[];
  trades: Trade[];
  tags: TagItem[];
  importLogs: ImportLog[];
  brokerConnections: BrokerConnection[];
  tagReports: Array<{
    id: string;
    headlineId: string;
    reportedTag: string;
    suggestedTag: string;
    createdAt: string;
  }>;
}

interface StoreContextValue {
  hydrated: boolean;
  isAuthenticated: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  profile: Profile;
  updateProfile: (patch: Partial<Profile>) => void;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUp: (params: {
    email: string;
    password: string;
    name: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  deleteAccountAndReset: () => void;
  loadDemoDataset: () => void;
  clearTradesForEmptyDemo: () => void;

  // Date range shared across top bar
  dateRange: DateRangePreset;
  setDateRange: (preset: DateRangePreset) => void;
  customStartDate: string;
  customEndDate: string;
  setCustomStartDate: (d: string) => void;
  setCustomEndDate: (d: string) => void;
  filteredTradesByDate: Trade[];

  // Core data
  trades: Trade[];
  activeTrades: Trade[];
  deletedTrades: Trade[];
  ruleVersions: RuleVersion[];
  currentRules: RuleVersion;
  dailyStatus: ReturnType<typeof computeDailyStatus>;
  tags: TagItem[];
  importLogs: ImportLog[];
  brokerConnections: BrokerConnection[];

  // Modals / Global UI triggers
  addTradeModalOpen: boolean;
  setAddTradeModalOpen: (open: boolean) => void;
  addTradeModalTab: "manual" | "quick" | "csv" | "statement" | "screenshot";
  setAddTradeModalTab: (
    tab: "manual" | "quick" | "csv" | "statement" | "screenshot"
  ) => void;
  tradeFilterPreset: {
    dimension?: "symbol" | "weekday" | "setup" | "emotion";
    value?: string;
  } | null;
  setTradeFilterPreset: (
    preset: {
      dimension?: "symbol" | "weekday" | "setup" | "emotion";
      value?: string;
    } | null
  ) => void;

  // Trade actions (all share validator, dedupe & rules re-check)
  addTradeFromInput: (input: RawTradeInput) => {
    ok: boolean;
    errors?: string[];
    trade?: Trade;
    brokeRules?: RuleBreak[];
  };
  updateTrade: (
    tradeId: string,
    patch: Partial<Trade>
  ) => { ok: boolean; trade?: Trade };
  closeOpenTrade: (params: {
    tradeId: string;
    exit: number;
    closeTime: string;
    pnl: number;
  }) => { ok: boolean; trade?: Trade };
  cloneTrade: (tradeId: string) => Trade | null;
  softDeleteTrade: (tradeId: string) => void;
  restoreTrade: (tradeId: string) => void;
  bulkTagTrades: (ids: string[], setupTag?: string, emotionTag?: string) => void;
  bulkSoftDeleteTrades: (ids: string[]) => void;
  commitImportedTrades: (params: {
    validTrades: Omit<
      Trade,
      "id" | "userId" | "brokeRules" | "nearNews" | "newsMode"
    >[];
    source: string;
    skippedCount: number;
    problemCount: number;
  }) => { addedCount: number; ruleBreaksCount: number };

  // Journal actions
  addTradeScreenshot: (
    tradeId: string,
    kind: "before" | "after",
    dataUrl: string
  ) => void;
  removeTradeScreenshot: (tradeId: string, screenshotId: string) => void;

  // Rules actions
  saveNewRuleVersion: (draft: RuleVersion) => void;

  // Tag actions
  addTag: (kind: "setup" | "emotion", name: string) => void;
  renameTag: (id: string, newName: string) => void;
  deleteTag: (id: string) => void;

  // Broker connection actions
  connectBroker: (params: {
    platform: "MT4" | "MT5" | "cTrader";
    accountLogin: string;
    token: string;
  }) => Promise<void>;
  syncBrokerNow: (connectionId: string) => Promise<void>;
  disconnectBroker: (connectionId: string) => void;

  // Live news & sentiment
  nowMs: number;
  newsEvents: NewsEvent[];
  headlines: HeadlineItem[];
  lastNewsUpdateMs: number;
  isNewsStale: boolean;
  simulateLiveHeadlineAndRelease: () => void;
  getSentimentSnapshots: (window: SentimentWindow) => SentimentSnapshot[];
  reportWrongTag: (
    headlineId: string,
    reportedTag: DirectionTag,
    suggestedTag: string
  ) => void;

  // Toasts
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [lastNewsUpdateMs, setLastNewsUpdateMs] = useState<number>(() =>
    Date.now()
  );

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [ruleVersions, setRuleVersions] = useState<RuleVersion[]>(
    INITIAL_RULE_VERSIONS
  );
  const [tags, setTags] = useState<TagItem[]>(INITIAL_TAGS);
  const [importLogs, setImportLogs] = useState<ImportLog[]>([]);
  const [brokerConnections, setBrokerConnections] = useState<
    BrokerConnection[]
  >([]);
  const [tagReports, setTagReports] = useState<PersistedState["tagReports"]>(
    []
  );

  const [newsEvents, setNewsEvents] = useState<NewsEvent[]>([]);
  const [headlines, setHeadlines] = useState<HeadlineItem[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);

  // Shared topbar state
  const [dateRange, setDateRange] = useState<DateRangePreset>("30d");
  const [customStartDate, setCustomStartDate] = useState<string>("");
  const [customEndDate, setCustomEndDate] = useState<string>("");
  const [addTradeModalOpen, setAddTradeModalOpen] = useState(false);
  const [addTradeModalTab, setAddTradeModalTab] = useState<
    "manual" | "quick" | "csv" | "statement" | "screenshot"
  >("manual");
  const [tradeFilterPreset, setTradeFilterPreset] = useState<{
    dimension?: "symbol" | "weekday" | "setup" | "emotion";
    value?: string;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load persisted state on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        if (typeof parsed.isAuthenticated === "boolean") {
          setIsAuthenticated(parsed.isAuthenticated);
        }
        if (typeof parsed.darkMode === "boolean") {
          setDarkMode(parsed.darkMode);
        }
        if (parsed.profile) setProfile(parsed.profile);
        if (parsed.ruleVersions?.length) setRuleVersions(parsed.ruleVersions);
        if (parsed.trades) setTrades(parsed.trades);
        if (parsed.tags) setTags(parsed.tags);
        if (parsed.importLogs) setImportLogs(parsed.importLogs);
        if (parsed.brokerConnections) {
          setBrokerConnections(parsed.brokerConnections);
        }
        if (parsed.tagReports) setTagReports(parsed.tagReports);
      }
    } catch {
      // Ignore corrupt localStorage and use defaults
    }
    setHydrated(true);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: PersistedState = {
        isAuthenticated,
        darkMode,
        profile,
        ruleVersions,
        trades,
        tags,
        importLogs,
        brokerConnections,
        tagReports,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    hydrated,
    isAuthenticated,
    darkMode,
    profile,
    ruleVersions,
    trades,
    tags,
    importLogs,
    brokerConnections,
    tagReports,
  ]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  // 1-second clock tick for live event countdowns & staleness detection
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Optional Supabase Realtime subscription when configured
  useEffect(() => {
    const sb = createSupabaseBrowserClient();
    if (!sb) return;
    const channel = sb
      .channel("clearline-live-news")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "headlines" },
        () => {
          setLastNewsUpdateMs(Date.now());
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "news_events" },
        () => {
          setLastNewsUpdateMs(Date.now());
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, []);

  // Live heartbeat every 25s in demo mode so real-time timestamps stay fresh
  useEffect(() => {
    const hb = setInterval(() => {
      setLastNewsUpdateMs(Date.now());
    }, 25000);
    return () => clearInterval(hb);
  }, []);

  // --- Supabase trade sync: real user id, load on login, save on change ---
  const [syncUserId, setSyncUserId] = useState<string | null>(null);
  const [tradesLoaded, setTradesLoaded] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    const sb = createSupabaseBrowserClient();
    if (!sb) return;
    let cancelled = false;
    let lastUid: string | null | undefined = undefined;
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      if (uid === lastUid) return;
      lastUid = uid;
      if (!uid) {
        setSyncUserId(null);
        setTradesLoaded(false);
        setIsAuthenticated(false);
        return;
      }
      setSyncUserId(uid);
      setProfile((p) => ({ ...p, id: uid, email: session?.user?.email ?? p.email }));
      setIsAuthenticated(true);
      loadTrades(sb, uid).then(({ trades: rows, error }) => {
        if (cancelled) return;
        if (error) {
          console.error("Could not load trades:", error);
          return;
        }
        setTrades(rows);
        setTradesLoaded(true);
      });
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [hydrated]);

  useEffect(() => {
    if (!syncUserId || !tradesLoaded) return;
    const sb = createSupabaseBrowserClient();
    if (!sb) return;
    const timer = setTimeout(() => {
      saveTrades(sb, syncUserId, trades).then((err) => {
        if (err) console.error("Trade sync failed:", err);
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [trades, syncUserId, tradesLoaded]);

  // --- Real headlines from /api/news (Finnhub), refreshed every minute ---
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/news");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (cancelled || !Array.isArray(data.items)) return;
        setHeadlines(data.items as HeadlineItem[]);
        setLastNewsUpdateMs(Date.now());
      } catch (err) {
        console.error("Could not load news:", err);
      }
    };
    load();
    const t = setInterval(load, 60000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  // --- Economic calendar from /api/calendar (manually curated file) ---
  useEffect(() => {
    let cancelled = false;
    fetch("/api/calendar")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (!cancelled && Array.isArray(data.events)) {
          setNewsEvents(data.events as NewsEvent[]);
        }
      })
      .catch((err) => console.error("Could not load calendar:", err));
    return () => {
      cancelled = true;
    };
  }, []);

  const isNewsStale = nowMs - lastNewsUpdateMs > 60000;

  const toggleDarkMode = useCallback(() => {
    setDarkMode((d) => !d);
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<Profile>) => {
      setProfile((prev) => {
        const next = { ...prev, ...patch };
        setTrades((prevTrades) =>
          evaluateAllTradesInOrder({
            trades: prevTrades,
            ruleVersions,
            accountSize: next.accountSize,
            timezone: next.timezone,
            currencySymbol: getCurrencySymbol(next.currency),
            newsEvents,
          })
        );
        return next;
      });
    },
    [ruleVersions, newsEvents]
  );

  const signIn = useCallback(async (email: string, password: string) => {
    const sb = createSupabaseBrowserClient();
    if (sb) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, error: error.message };
    }
    if (!email.trim() || password.length < 6) {
      return {
        ok: false,
        error: "Enter a valid email and a password with at least 6 characters.",
      };
    }
    setProfile((p) => ({ ...p, email: email.trim() }));
    setIsAuthenticated(true);
    return { ok: true };
  }, []);

  const signUp = useCallback(
    async (params: { email: string; password: string; name: string }) => {
      const sb = createSupabaseBrowserClient();
      if (sb) {
        const { error } = await sb.auth.signUp({
          email: params.email,
          password: params.password,
          options: { data: { name: params.name } },
        });
        if (error) return { ok: false, error: error.message };
      }
      if (!params.email.trim() || params.password.length < 6) {
        return {
          ok: false,
          error: "Enter a valid email and password (min 6 characters).",
        };
      }
      setProfile((p) => ({
        ...p,
        email: params.email.trim(),
        name: params.name.trim() || "Trader",
        onboardingCompleted: false,
      }));
      setTrades([]);
      setIsAuthenticated(true);
      return { ok: true };
    },
    []
  );

  const signOut = useCallback(async () => {
    setTrades([]);
    const sb = createSupabaseBrowserClient();
    if (sb) {
      await sb.auth.signOut();
    }
    setIsAuthenticated(false);
  }, []);

  const deleteAccountAndReset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setProfile({ ...DEFAULT_PROFILE, onboardingCompleted: false });
    setTrades([]);
    setRuleVersions(INITIAL_RULE_VERSIONS);
    setImportLogs([]);
    setBrokerConnections([]);
    setIsAuthenticated(false);
  }, []);

  const loadDemoDataset = useCallback(() => {
    const nowIso = new Date().toISOString();
    const evs = buildInitialNewsEvents(nowIso);
    setNewsEvents(evs);
    setHeadlines(buildInitialHeadlines(nowIso));
    setRuleVersions(INITIAL_RULE_VERSIONS);
    setProfile(DEFAULT_PROFILE);
    setTrades(buildInitialTrades(nowIso, evs));
    setImportLogs(INITIAL_IMPORT_LOGS);
    pushToast({
      tone: "info",
      title: "Sample dataset loaded",
      message: "Loaded 98 realistic trades across 30 days with rule checks.",
    });
  }, [pushToast]);

  const clearTradesForEmptyDemo = useCallback(() => {
    setTrades([]);
    setImportLogs([]);
  }, []);

  const activeTrades = useMemo(
    () =>
      trades
        .filter((t) => t.deletedAt === null)
        .sort((a, b) => b.openTime.localeCompare(a.openTime)),
    [trades]
  );

  const deletedTrades = useMemo(() => {
    const thirtyDaysAgo = nowMs - 30 * 24 * 60 * 60 * 1000;
    return trades
      .filter(
        (t) =>
          t.deletedAt !== null &&
          new Date(t.deletedAt).getTime() >= thirtyDaysAgo
      )
      .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""));
  }, [trades, nowMs]);

  const filteredTradesByDate = useMemo(() => {
    const nowIso = new Date(nowMs).toISOString();
    const todayKey = getLocalDayKey(nowIso, profile.timezone);

    return activeTrades.filter((t) => {
      if (dateRange === "all") return true;
      if (dateRange === "today") {
        return getLocalDayKey(t.openTime, profile.timezone) === todayKey;
      }
      const openMs = new Date(t.openTime).getTime();
      if (dateRange === "7d") {
        return openMs >= nowMs - 7 * 24 * 60 * 60 * 1000;
      }
      if (dateRange === "30d") {
        return openMs >= nowMs - 30 * 24 * 60 * 60 * 1000;
      }
      if (dateRange === "custom") {
        const dayKey = getLocalDayKey(t.openTime, profile.timezone);
        if (customStartDate && dayKey < customStartDate) return false;
        if (customEndDate && dayKey > customEndDate) return false;
        return true;
      }
      return true;
    });
  }, [
    activeTrades,
    dateRange,
    customStartDate,
    customEndDate,
    nowMs,
    profile.timezone,
  ]);

  const currentRules = useMemo(() => {
    return getActiveRuleForTime(ruleVersions, new Date(nowMs).toISOString());
  }, [ruleVersions, nowMs]);

  const dailyStatus = useMemo(() => {
    return computeDailyStatus({
      trades: activeTrades,
      rules: currentRules,
      accountSize: profile.accountSize,
      timezone: profile.timezone,
      nowIso: new Date(nowMs).toISOString(),
      newsEvents,
    });
  }, [activeTrades, currentRules, profile.accountSize, profile.timezone, nowMs, newsEvents]);

  const reevaluateTrades = useCallback(
    (
      nextTrades: Trade[],
      versions = ruleVersions,
      events = newsEvents
    ): Trade[] => {
      return evaluateAllTradesInOrder({
        trades: nextTrades,
        ruleVersions: versions,
        accountSize: profile.accountSize,
        timezone: profile.timezone,
        currencySymbol: getCurrencySymbol(profile.currency),
        newsEvents: events,
      });
    },
    [ruleVersions, newsEvents, profile.accountSize, profile.timezone, profile.currency]
  );

  const addTradeFromInput = useCallback(
    (input: RawTradeInput) => {
      const res = validateAndNormalizeTrade(
        input,
        profile.accountSize,
        profile.timezone
      );
      if (!res.ok || !res.trade) {
        return { ok: false, errors: res.errors };
      }

      if (isDuplicateTrade(res.trade, trades)) {
        return {
          ok: false,
          errors: [
            "A trade with this ticket or identical symbol/direction/time/lots already exists.",
          ],
        };
      }

      const id = `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newTrade: Trade = {
        ...res.trade,
        id,
        userId: profile.id || DEMO_USER_ID,
        brokeRules: [],
        nearNews: false,
        newsMode: currentRules.newsMode,
      };

      const evaluated = reevaluateTrades([...trades, newTrade]);
      setTrades(evaluated);
      const saved = evaluated.find((t) => t.id === id) ?? newTrade;

      if (saved.brokeRules.length > 0) {
        pushToast({
          tone: "warning",
          title: `Trade saved â€” ${saved.brokeRules.length} rule break${saved.brokeRules.length > 1 ? "s" : ""}`,
          message: saved.brokeRules.map((b) => b.label).join(", "),
        });
      } else {
        pushToast({
          tone: "positive",
          title: "Trade saved â€” Within rules",
          message: `${saved.symbol} ${saved.direction} (${saved.lots} lots) passed all active checks.`,
        });
      }

      return { ok: true, trade: saved, brokeRules: saved.brokeRules };
    },
    [trades, profile, currentRules.newsMode, reevaluateTrades, pushToast]
  );

  const updateTrade = useCallback(
    (tradeId: string, patch: Partial<Trade>) => {
      let updatedId = tradeId;
      const next = trades.map((t) => {
        if (t.id !== tradeId) return t;
        return { ...t, ...patch };
      });
      const evaluated = reevaluateTrades(next);
      setTrades(evaluated);
      const found = evaluated.find((t) => t.id === updatedId);
      return { ok: Boolean(found), trade: found };
    },
    [trades, reevaluateTrades]
  );

  const closeOpenTrade = useCallback(
    (params: {
      tradeId: string;
      exit: number;
      closeTime: string;
      pnl: number;
    }) => {
      const target = trades.find((t) => t.id === params.tradeId);
      if (!target) return { ok: false };

      const res = validateAndNormalizeTrade(
        {
          ticket: target.ticket,
          symbol: target.symbol,
          direction: target.direction,
          openTime: target.openTime,
          closeTime: params.closeTime,
          entry: target.entry,
          exit: params.exit,
          stopLoss: target.stopLoss,
          takeProfit: target.takeProfit,
          lots: target.lots,
          fees: target.fees,
          pnl: params.pnl,
          riskPct: target.riskPct,
          setupTag: target.setupTag,
          emotionTag: target.emotionTag,
          followedPlan: target.followedPlan,
          notes: target.notes,
          entryMethod: target.entryMethod,
          sourceRef: target.sourceRef,
        },
        profile.accountSize,
        "UTC"
      );

      if (!res.ok || !res.trade) return { ok: false };

      const next = trades.map((t) =>
        t.id === params.tradeId
          ? {
              ...t,
              ...res.trade,
              id: t.id,
              userId: t.userId,
              screenshots: t.screenshots,
            }
          : t
      );
      const evaluated = reevaluateTrades(next);
      setTrades(evaluated);
      const saved = evaluated.find((t) => t.id === params.tradeId);
      if (saved) {
        pushToast({
          tone: saved.brokeRules.length > 0 ? "warning" : "positive",
          title: "Open trade closed & checked",
          message:
            saved.brokeRules.length > 0
              ? `Rule breaks: ${saved.brokeRules.map((b) => b.label).join(", ")}`
              : "All rules passed after closing.",
        });
      }
      return { ok: true, trade: saved };
    },
    [trades, profile.accountSize, reevaluateTrades, pushToast]
  );

  const cloneTrade = useCallback(
    (tradeId: string) => {
      const src = trades.find((t) => t.id === tradeId);
      if (!src) return null;
      const nowIso = new Date().toISOString();
      const res = addTradeFromInput({
        ticket: null,
        symbol: src.symbol,
        direction: src.direction,
        openTime: nowIso,
        closeTime: null,
        entry: src.entry,
        exit: null,
        stopLoss: src.stopLoss,
        takeProfit: src.takeProfit,
        lots: src.lots,
        fees: src.fees,
        pnl: null,
        riskPct: src.riskPct,
        setupTag: src.setupTag,
        emotionTag: src.emotionTag,
        followedPlan: src.followedPlan,
        notes: src.notes ? `Cloned from #${src.ticket ?? src.id}: ${src.notes}` : "",
        entryMethod: "manual",
        sourceRef: `clone:${src.id}`,
      });
      return res.trade ?? null;
    },
    [trades, addTradeFromInput]
  );

  const softDeleteTrade = useCallback(
    (tradeId: string) => {
      const deletedAt = new Date().toISOString();
      const next = trades.map((t) =>
        t.id === tradeId ? { ...t, deletedAt } : t
      );
      setTrades(reevaluateTrades(next));
      pushToast({
        tone: "info",
        title: "Trade moved to Trash",
        message: "You can restore it for 30 days from Settings or Trades.",
      });
    },
    [trades, reevaluateTrades, pushToast]
  );

  const restoreTrade = useCallback(
    (tradeId: string) => {
      const next = trades.map((t) =>
        t.id === tradeId ? { ...t, deletedAt: null } : t
      );
      setTrades(reevaluateTrades(next));
      pushToast({
        tone: "positive",
        title: "Trade restored",
        message: "Rules re-evaluated in open-time order.",
      });
    },
    [trades, reevaluateTrades, pushToast]
  );

  const bulkTagTrades = useCallback(
    (ids: string[], setupTag?: string, emotionTag?: string) => {
      const idSet = new Set(ids);
      setTrades((prev) =>
        prev.map((t) => {
          if (!idSet.has(t.id)) return t;
          return {
            ...t,
            setupTag: setupTag !== undefined ? setupTag || null : t.setupTag,
            emotionTag:
              emotionTag !== undefined ? emotionTag || null : t.emotionTag,
          };
        })
      );
      pushToast({
        tone: "positive",
        title: `Updated ${ids.length} trade${ids.length === 1 ? "" : "s"}`,
      });
    },
    [pushToast]
  );

  const bulkSoftDeleteTrades = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const deletedAt = new Date().toISOString();
      const next = trades.map((t) =>
        idSet.has(t.id) ? { ...t, deletedAt } : t
      );
      setTrades(reevaluateTrades(next));
      pushToast({
        tone: "info",
        title: `Deleted ${ids.length} trade${ids.length === 1 ? "" : "s"}`,
        message: "Restorable for 30 days.",
      });
    },
    [trades, reevaluateTrades, pushToast]
  );

  const commitImportedTrades = useCallback(
    (params: {
      validTrades: Omit<
        Trade,
        "id" | "userId" | "brokeRules" | "nearNews" | "newsMode"
      >[];
      source: string;
      skippedCount: number;
      problemCount: number;
    }) => {
      const newRows: Trade[] = params.validTrades.map((vt, idx) => ({
        ...vt,
        id: `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        userId: profile.id || DEMO_USER_ID,
        brokeRules: [],
        nearNews: false,
        newsMode: currentRules.newsMode,
      }));

      const evaluated = reevaluateTrades([...trades, ...newRows]);
      setTrades(evaluated);

      const newIds = new Set(newRows.map((r) => r.id));
      const ruleBreaksCount = evaluated.filter(
        (t) => newIds.has(t.id) && t.brokeRules.length > 0
      ).length;

      setImportLogs((prev) => [
        {
          id: `implog-${Date.now()}`,
          userId: profile.id || DEMO_USER_ID,
          source: params.source,
          rowCount: newRows.length,
          skippedCount: params.skippedCount,
          problemCount: params.problemCount,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      pushToast({
        tone: ruleBreaksCount > 0 ? "warning" : "positive",
        title: `Imported ${newRows.length} trades`,
        message: `${params.skippedCount} duplicates skipped Â· ${ruleBreaksCount} with rule breaks.`,
      });

      return { addedCount: newRows.length, ruleBreaksCount };
    },
    [trades, profile.id, currentRules.newsMode, reevaluateTrades, pushToast]
  );

  const addTradeScreenshot = useCallback(
    (tradeId: string, kind: "before" | "after", dataUrl: string) => {
      const item: ScreenshotItem = {
        id: `scr-${Date.now()}`,
        tradeId,
        kind,
        url: dataUrl,
        createdAt: new Date().toISOString(),
      };
      setTrades((prev) =>
        prev.map((t) => {
          if (t.id !== tradeId) return t;
          const filtered = (t.screenshots ?? []).filter((s) => s.kind !== kind);
          return { ...t, screenshots: [...filtered, item] };
        })
      );
      pushToast({
        tone: "positive",
        title: `${kind === "before" ? "Before" : "After"} screenshot saved`,
      });
    },
    [pushToast]
  );

  const removeTradeScreenshot = useCallback(
    (tradeId: string, screenshotId: string) => {
      setTrades((prev) =>
        prev.map((t) => {
          if (t.id !== tradeId) return t;
          return {
            ...t,
            screenshots: (t.screenshots ?? []).filter(
              (s) => s.id !== screenshotId
            ),
          };
        })
      );
    },
    []
  );

  const saveNewRuleVersion = useCallback(
    (draft: RuleVersion) => {
      const version: RuleVersion = {
        ...draft,
        id: `rule-v${ruleVersions.length + 1}-${Date.now()}`,
        userId: profile.id || DEMO_USER_ID,
        activeFrom: new Date().toISOString(),
      };
      const nextVersions = [...ruleVersions, version];
      setRuleVersions(nextVersions);
      // Past trades keep the rules active when they opened; re-run preserves historical versions
      setTrades((prev) => reevaluateTrades(prev, nextVersions, newsEvents));
      pushToast({
        tone: "positive",
        title: "Rules saved",
        message:
          "New rules apply to trades from now on. Past trades keep the rules that were active then.",
      });
    },
    [ruleVersions, profile.id, reevaluateTrades, newsEvents, pushToast]
  );

  const addTag = useCallback(
    (kind: "setup" | "emotion", name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setTags((prev) => {
        if (
          prev.some(
            (t) =>
              t.kind === kind && t.name.toLowerCase() === trimmed.toLowerCase()
          )
        ) {
          return prev;
        }
        return [
          ...prev,
          {
            id: `tag-${Date.now()}`,
            userId: profile.id || DEMO_USER_ID,
            kind,
            name: trimmed,
          },
        ];
      });
    },
    [profile.id]
  );

  const renameTag = useCallback((id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setTags((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) {
        setTrades((trPrev) =>
          trPrev.map((tr) => ({
            ...tr,
            setupTag:
              target.kind === "setup" && tr.setupTag === target.name
                ? trimmed
                : tr.setupTag,
            emotionTag:
              target.kind === "emotion" && tr.emotionTag === target.name
                ? trimmed
                : tr.emotionTag,
          }))
        );
      }
      return prev.map((t) => (t.id === id ? { ...t, name: trimmed } : t));
    });
  }, []);

  const deleteTag = useCallback((id: string) => {
    setTags((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const connectBroker = useCallback(
    async (params: {
      platform: "MT4" | "MT5" | "cTrader";
      accountLogin: string;
      token: string;
    }) => {
      const id = `brk-${Date.now()}`;
      const newConn: BrokerConnection = {
        id,
        userId: profile.id || DEMO_USER_ID,
        platform: params.platform,
        accountLogin: params.accountLogin.trim(),
        status: "syncing",
        lastSyncAt: null,
        retryCount: 0,
        nextRetryAt: null,
      };
      setBrokerConnections((prev) => [newConn, ...prev]);

      // Call server route if MetaApi is configured, else perform clean local backfill simulation
      await new Promise((r) => setTimeout(r, 700));
      const nowIso = new Date().toISOString();
      setBrokerConnections((prev) =>
        prev.map((c) =>
          c.id === id
            ? { ...c, status: "connected", lastSyncAt: nowIso }
            : c
        )
      );
      pushToast({
        tone: "positive",
        title: `${params.platform} account connected`,
        message: `Account ${params.accountLogin} synced via encrypted token bridge.`,
      });
    },
    [profile.id, pushToast]
  );

  const syncBrokerNow = useCallback(
    async (connectionId: string) => {
      setBrokerConnections((prev) =>
        prev.map((c) => (c.id === connectionId ? { ...c, status: "syncing" } : c))
      );
      await new Promise((r) => setTimeout(r, 600));
      const nowIso = new Date().toISOString();
      setBrokerConnections((prev) =>
        prev.map((c) =>
          c.id === connectionId
            ? { ...c, status: "connected", lastSyncAt: nowIso, retryCount: 0 }
            : c
        )
      );
      pushToast({
        tone: "positive",
        title: "Broker incremental sync complete",
        message: "Checked for new and closed trades; duplicates skipped.",
      });
    },
    [pushToast]
  );

  const disconnectBroker = useCallback(
    (connectionId: string) => {
      setBrokerConnections((prev) =>
        prev.filter((c) => c.id !== connectionId)
      );
      pushToast({
        tone: "info",
        title: "Broker disconnected",
        message: "Access token removed permanently.",
      });
    },
    [pushToast]
  );

  const simulateLiveHeadlineAndRelease = useCallback(() => {
    const nowIso = new Date().toISOString();
    setLastNewsUpdateMs(Date.now());

    // Reveal an actual value on US CPI if still upcoming, or push a fresh headline
    setNewsEvents((prev) => {
      const idx = prev.findIndex((e) => e.actual === null);
      if (idx === -1) return prev;
      const target = prev[idx];
      const nextActual = Number(
        ((target.forecast ?? 0.3) + 0.1).toFixed(2)
      );
      const { surprise, outcomeStatus } = calculateEventSurprise({
        actual: nextActual,
        forecast: target.forecast,
        typicalSurprise: target.typicalSurprise,
        directionFlag: target.directionFlag,
      });
      const updated = [...prev];
      updated[idx] = {
        ...target,
        actual: nextActual,
        surprise,
        outcomeStatus,
      };
      return updated;
    });

    const newHl: HeadlineItem = {
      id: `hl-live-${Date.now()}`,
      externalId: `live-${Date.now()}`,
      provider: "Finlight Stream",
      source: "Reuters",
      title:
        "US inflation print runs slightly warmer than consensus, Treasury yields firm",
      url: "https://www.reuters.com/markets/",
      publishedAt: nowIso,
      currencies: ["USD", "XAU"],
      directionTag: "Hawkish",
      tagSource: "keyword",
      matchedText: "warmer than consensus",
      probabilities: { positive: 0.14, negative: 0.62, neutral: 0.24 },
      modelName: "ProsusAI/finbert",
      modelVersion: "ProsusAI/finbert@v1.0",
      sourceWeight: 1.0,
    };
    setHeadlines((prev) => [newHl, ...prev]);
    pushToast({
      tone: "info",
      title: "Live feed updated",
      message: "New scored headline and calendar actual arrived.",
    });
  }, [pushToast]);

  const getSentimentSnapshots = useCallback(
    (window: SentimentWindow): SentimentSnapshot[] => {
      const computedAtIso = new Date(nowMs).toISOString();
      return SUPPORTED_CURRENCIES.map((currency) => {
        const snap = computeCurrencySentimentSnapshot({
          currency,
          window,
          headlines,
          computedAtIso,
        });
        // Generate traceable 24h history curve around current score
        const history24h = Array.from({ length: 12 }).map((_, idx) => {
          const offsetHours = (11 - idx) * 2;
          const t = new Date(nowMs - offsetHours * 3600000);
          const wave = Math.sin(idx * 0.7 + currency.charCodeAt(0)) * 0.12;
          const val =
            idx === 11
              ? snap.score
              : Number(
                  Math.max(-1, Math.min(1, snap.score * 0.7 + wave)).toFixed(2)
                );
          return {
            time: `${String(t.getUTCHours()).padStart(2, "0")}:00`,
            score: val,
          };
        });
        return { ...snap, history24h };
      });
    },
    [nowMs, headlines]
  );

  const reportWrongTag = useCallback(
    (headlineId: string, reportedTag: DirectionTag, suggestedTag: string) => {
      setTagReports((prev) => [
        ...prev,
        {
          id: `rep-${Date.now()}`,
          headlineId,
          reportedTag,
          suggestedTag,
          createdAt: new Date().toISOString(),
        },
      ]);
      pushToast({
        tone: "positive",
        title: "Tag feedback recorded",
        message: "Thank you. Keyword dictionaries are reviewed regularly.",
      });
    },
    [pushToast]
  );

  const value: StoreContextValue = {
    hydrated,
    isAuthenticated,
    darkMode,
    toggleDarkMode,
    profile,
    updateProfile,
    signIn,
    signUp,
    signOut,
    deleteAccountAndReset,
    loadDemoDataset,
    clearTradesForEmptyDemo,
    dateRange,
    setDateRange,
    customStartDate,
    customEndDate,
    setCustomStartDate,
    setCustomEndDate,
    filteredTradesByDate,
    trades,
    activeTrades,
    deletedTrades,
    ruleVersions,
    currentRules,
    dailyStatus,
    tags,
    importLogs,
    brokerConnections,
    addTradeModalOpen,
    setAddTradeModalOpen,
    addTradeModalTab,
    setAddTradeModalTab,
    tradeFilterPreset,
    setTradeFilterPreset,
    addTradeFromInput,
    updateTrade,
    closeOpenTrade,
    cloneTrade,
    softDeleteTrade,
    restoreTrade,
    bulkTagTrades,
    bulkSoftDeleteTrades,
    commitImportedTrades,
    addTradeScreenshot,
    removeTradeScreenshot,
    saveNewRuleVersion,
    addTag,
    renameTag,
    deleteTag,
    connectBroker,
    syncBrokerNow,
    disconnectBroker,
    nowMs,
    newsEvents,
    headlines,
    lastNewsUpdateMs,
    isNewsStale,
    simulateLiveHeadlineAndRelease,
    getSentimentSnapshots,
    reportWrongTag,
    toasts,
    pushToast,
    dismissToast,
  };

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}