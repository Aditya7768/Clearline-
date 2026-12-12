import { computeTradeRMultiple } from "./metrics";
import type { EntryMethod, Trade, TradeDirection } from "./types";

export interface RawTradeInput {
  ticket?: string | null;
  symbol: string;
  direction: string;
  openTime: string;
  closeTime?: string | null;
  entry: number | string;
  exit?: number | string | null;
  stopLoss?: number | string | null;
  takeProfit?: number | string | null;
  lots: number | string;
  fees?: number | string | null;
  pnl?: number | string | null;
  riskPct?: number | string | null;
  setupTag?: string | null;
  emotionTag?: string | null;
  followedPlan?: boolean | null;
  notes?: string;
  entryMethod: EntryMethod;
  sourceRef?: string | null;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  trade?: Omit<Trade, "id" | "userId" | "brokeRules" | "nearNews" | "newsMode">;
}

export interface CsvColumnMapping {
  ticket?: string;
  symbol: string;
  direction: string;
  openTime: string;
  closeTime?: string;
  lots: string;
  entry: string;
  exit?: string;
  stopLoss?: string;
  takeProfit?: string;
  fees?: string;
  pnl?: string;
}

export interface ImportRowProblem {
  rowNumber: number;
  raw: Record<string, string>;
  reasons: string[];
}

export interface ParsedImportPreview {
  validTrades: Omit<
    Trade,
    "id" | "userId" | "brokeRules" | "nearNews" | "newsMode"
  >[];
  duplicateTrades: Omit<
    Trade,
    "id" | "userId" | "brokeRules" | "nearNews" | "newsMode"
  >[];
  problems: ImportRowProblem[];
}

/**
 * Parses numbers flexibly across US (1,234.56) and EU (1.234,56 / 123,45) decimal formats.
 */
export function parseFlexibleNumber(
  val: number | string | null | undefined
): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : null;
  }
  const trimmed = val.trim().replace(/[$€£¥\s]/g, "");
  if (!trimmed || trimmed === "-" || trimmed === "—") return null;

  let normalized = trimmed;
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");
  if (hasComma && hasDot) {
    if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
      // European: 1.234,56
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      // US: 1,234.56
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasComma && !hasDot) {
    // Check if decimal comma like 0,85 or 125,50 vs thousands 1,000
    const parts = normalized.split(",");
    if (parts.length === 2 && parts[1].length <= 5 && parts[1].length !== 3) {
      normalized = normalized.replace(",", ".");
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * Normalizes a local date/time string in a given IANA timezone (or explicit offset) into UTC ISO.
 */
export function normalizeTimeToUtc(
  rawTime: string,
  sourceTimezone = "UTC"
): string | null {
  const cleaned = rawTime.trim();
  if (!cleaned) return null;

  // Already has Z or offset like +02:00 / -05:00
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(cleaned)) {
    const d = new Date(cleaned);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // Handle MT4/MT5 style "2026.12.05 13:20:00" or "2026-12-05 13:20"
  const normalized = cleaned
    .replace(/\./g, "-")
    .replace(" ", "T");

  const match = normalized.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );

  if (!match) {
    const fallback = new Date(cleaned);
    return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4] ?? 0);
  const minute = Number(match[5] ?? 0);
  const second = Number(match[6] ?? 0);

  if (sourceTimezone === "UTC") {
    const ms = Date.UTC(year, month - 1, day, hour, minute, second);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }

  // Convert wall-clock time in sourceTimezone to UTC via Intl offset calculation
  const approxUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: sourceTimezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(approxUtc);

    const pYear = Number(parts.find((p) => p.type === "year")?.value);
    const pMonth = Number(parts.find((p) => p.type === "month")?.value);
    const pDay = Number(parts.find((p) => p.type === "day")?.value);
    const pHour = Number(parts.find((p) => p.type === "hour")?.value) % 24;
    const pMin = Number(parts.find((p) => p.type === "minute")?.value);
    const pSec = Number(parts.find((p) => p.type === "second")?.value);

    const renderedAsUtc = Date.UTC(pYear, pMonth - 1, pDay, pHour, pMin, pSec);
    const offsetMs = renderedAsUtc - approxUtc.getTime();
    return new Date(approxUtc.getTime() - offsetMs).toISOString();
  } catch {
    return approxUtc.toISOString();
  }
}

export function normalizeDirection(raw: string): TradeDirection | null {
  const s = raw.trim().toLowerCase();
  if (s === "buy" || s === "long" || s === "b") return "Buy";
  if (s === "sell" || s === "short" || s === "s") return "Sell";
  return null;
}

/**
 * Estimates risk % and R multiple when stopLoss & entry & lots are provided.
 */
export function estimateRiskAndR(params: {
  symbol: string;
  entry: number;
  stopLoss: number | null;
  lots: number;
  pnl: number | null;
  accountSize: number;
  explicitRiskPct?: number | null;
}): { riskPct: number | null; rMultiple: number | null } {
  const {
    symbol,
    entry,
    stopLoss,
    lots,
    pnl,
    accountSize,
    explicitRiskPct,
  } = params;

  let riskPct = explicitRiskPct ?? null;

  if (riskPct === null && stopLoss !== null && accountSize > 0 && lots > 0) {
    const priceDiff = Math.abs(entry - stopLoss);
    const sym = symbol.toUpperCase();
    // Approximate contract value per 1.00 lot for common FX/Gold/Indices
    let contractSize = 100000;
    if (sym.includes("XAU") || sym.includes("GOLD")) {
      contractSize = 100;
    } else if (
      sym.includes("NAS") ||
      sym.includes("US30") ||
      sym.includes("SPX") ||
      sym.includes("GER")
    ) {
      contractSize = 1;
    } else if (sym.includes("JPY")) {
      // Approx quote-to-USD conversion for JPY pairs
      contractSize = 100000 / (entry > 20 ? entry : 150);
    }

    const dollarRisk = priceDiff * lots * contractSize;
    if (dollarRisk > 0) {
      riskPct = Number(((dollarRisk / accountSize) * 100).toFixed(2));
    }
  }

  let rMultiple: number | null = null;
  if (pnl !== null && riskPct !== null && riskPct > 0 && accountSize > 0) {
    const riskMoney = (accountSize * riskPct) / 100;
    rMultiple = computeTradeRMultiple(pnl, riskMoney);
    if (rMultiple !== null) {
      rMultiple = Number(rMultiple.toFixed(2));
    }
  }

  return { riskPct, rMultiple };
}

/**
 * Shared validator for EVERY entry method (manual, quick, csv, statement, broker, screenshot).
 */
export function validateAndNormalizeTrade(
  input: RawTradeInput,
  accountSize: number,
  sourceTimezone = "UTC"
): ValidationResult {
  const errors: string[] = [];

  const symbol = (input.symbol ?? "").trim().toUpperCase().replace(/[^A-Z0-9._-]/g, "");
  if (!symbol) {
    errors.push("Symbol is required.");
  }

  const direction = normalizeDirection(input.direction ?? "");
  if (!direction) {
    errors.push("Direction must be Buy or Sell.");
  }

  const openTime = normalizeTimeToUtc(input.openTime ?? "", sourceTimezone);
  if (!openTime) {
    errors.push("Valid open time is required.");
  }

  let closeTime: string | null = null;
  if (input.closeTime && String(input.closeTime).trim() !== "") {
    closeTime = normalizeTimeToUtc(String(input.closeTime), sourceTimezone);
    if (!closeTime) {
      errors.push("Close time is invalid.");
    } else if (openTime && new Date(closeTime) < new Date(openTime)) {
      errors.push("Close time cannot be earlier than open time.");
    }
  }

  const entry = parseFlexibleNumber(input.entry);
  if (entry === null || entry <= 0) {
    errors.push("Entry price must be greater than 0.");
  }

  const lots = parseFlexibleNumber(input.lots);
  if (lots === null || lots <= 0) {
    errors.push("Lots / size must be greater than 0.");
  }

  const exit = parseFlexibleNumber(input.exit);
  const stopLoss = parseFlexibleNumber(input.stopLoss);
  const takeProfit = parseFlexibleNumber(input.takeProfit);
  const fees = parseFlexibleNumber(input.fees) ?? 0;
  const pnl = parseFlexibleNumber(input.pnl);
  const explicitRiskPct = parseFlexibleNumber(input.riskPct);

  if (errors.length > 0 || !direction || !openTime || entry === null || lots === null) {
    return { ok: false, errors };
  }

  const { riskPct, rMultiple } = estimateRiskAndR({
    symbol,
    entry,
    stopLoss,
    lots,
    pnl,
    accountSize,
    explicitRiskPct,
  });

  return {
    ok: true,
    errors: [],
    trade: {
      ticket: input.ticket ? String(input.ticket).trim() || null : null,
      symbol,
      direction,
      openTime,
      closeTime,
      entry,
      exit,
      stopLoss,
      takeProfit,
      lots,
      fees,
      pnl,
      riskPct,
      rMultiple,
      setupTag: input.setupTag?.trim() || null,
      emotionTag: input.emotionTag?.trim() || null,
      followedPlan: input.followedPlan ?? null,
      notes: input.notes ?? "",
      entryMethod: input.entryMethod,
      sourceRef: input.sourceRef ?? null,
      deletedAt: null,
      screenshots: [],
    },
  };
}

/**
 * PRD 6.3 Deduplication key:
 * Matches on broker ticket when present, or on (symbol, direction, openTime, lots) when no ticket exists.
 */
export function buildDedupeKeys(trade: {
  ticket: string | null;
  symbol: string;
  direction: TradeDirection;
  openTime: string;
  lots: number;
}): { ticketKey: string | null; signatureKey: string } {
  const ticketKey = trade.ticket ? `ticket:${trade.ticket.trim()}` : null;
  const signatureKey = `sig:${trade.symbol.toUpperCase()}|${trade.direction}|${trade.openTime}|${trade.lots.toFixed(4)}`;
  return { ticketKey, signatureKey };
}

export function isDuplicateTrade(
  candidate: {
    ticket: string | null;
    symbol: string;
    direction: TradeDirection;
    openTime: string;
    lots: number;
  },
  existingTrades: Trade[]
): boolean {
  const active = existingTrades.filter((t) => t.deletedAt === null);
  const { ticketKey, signatureKey } = buildDedupeKeys(candidate);

  for (const t of active) {
    const existingKeys = buildDedupeKeys(t);
    if (ticketKey && existingKeys.ticketKey) {
      if (ticketKey === existingKeys.ticketKey) return true;
      continue; // Both have distinct tickets -> not duplicates (supports partial closes)
    }
    if (signatureKey === existingKeys.signatureKey) {
      return true;
    }
  }
  return false;
}

/**
 * Parses CSV text handling quoted fields, commas, semicolons, or tabs.
 */
export function parseCsvText(csvText: string): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };

  // Detect delimiter: tab, semicolon, or comma
  const first = lines[0];
  const delimiter =
    first.split("\t").length > 2
      ? "\t"
      : first.split(";").length > first.split(",").length
      ? ";"
      : ",";

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    if (cells.every((c) => c === "")) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? "";
    });
    rows.push(obj);
  }
  return { headers, rows };
}

/**
 * Auto-guesses column mapping from MT4/MT5/cTrader CSV header names (IMP-2).
 */
export function autoGuessCsvMapping(headers: string[]): CsvColumnMapping {
  const findHeader = (patterns: RegExp[]): string => {
    for (const pat of patterns) {
      const found = headers.find((h) => pat.test(h.trim().toLowerCase()));
      if (found) return found;
    }
    return "";
  };

  return {
    ticket: findHeader([/^ticket$/, /^position$/, /^order$/, /deal/, /^id$/]) || undefined,
    symbol: findHeader([/^symbol$/, /^item$/, /pair/, /instrument/]),
    direction: findHeader([/^type$/, /^direction$/, /^side$/, /action/]),
    openTime: findHeader([/open.?time/, /^time$/, /entry.?time/, /^date$/]),
    closeTime: findHeader([/close.?time/, /exit.?time/]) || undefined,
    lots: findHeader([/^lots?$/, /^volume$/, /^size$/, /qty/]),
    entry: findHeader([/open.?price/, /^entry$/, /^price$/]),
    exit: findHeader([/close.?price/, /^exit$/]) || undefined,
    stopLoss: findHeader([/^s\/?l$/, /stop.?loss/]) || undefined,
    takeProfit: findHeader([/^t\/?p$/, /take.?profit/]) || undefined,
    fees: findHeader([/commission/, /^fees?$/, /swap/]) || undefined,
    pnl: findHeader([/^profit$/, /^pnl$/, /net.?profit/, /^result$/]) || undefined,
  };
}

/**
 * Validates and deduplicates mapped CSV rows (IMP-4, IMP-5).
 */
export function previewMappedImport(params: {
  rows: Record<string, string>[];
  mapping: CsvColumnMapping;
  existingTrades: Trade[];
  accountSize: number;
  sourceTimezone: string;
  entryMethod: EntryMethod;
  sourceRef: string;
}): ParsedImportPreview {
  const {
    rows,
    mapping,
    existingTrades,
    accountSize,
    sourceTimezone,
    entryMethod,
    sourceRef,
  } = params;

  const validTrades: ParsedImportPreview["validTrades"] = [];
  const duplicateTrades: ParsedImportPreview["duplicateTrades"] = [];
  const problems: ImportRowProblem[] = [];

  const seenInBatchTickets = new Set<string>();
  const seenInBatchSigs = new Set<string>();

  rows.forEach((raw, idx) => {
    const dirRaw = raw[mapping.direction] ?? "";
    // Skip balance/deposit rows from MT4/MT5 exports cleanly if marked as balance/credit
    if (/^(balance|credit|deposit|withdrawal)$/i.test(dirRaw.trim())) {
      return;
    }

    const res = validateAndNormalizeTrade(
      {
        ticket: mapping.ticket ? raw[mapping.ticket] : null,
        symbol: raw[mapping.symbol] ?? "",
        direction: dirRaw,
        openTime: raw[mapping.openTime] ?? "",
        closeTime: mapping.closeTime ? raw[mapping.closeTime] : null,
        entry: raw[mapping.entry] ?? "",
        exit: mapping.exit ? raw[mapping.exit] : null,
        stopLoss: mapping.stopLoss ? raw[mapping.stopLoss] : null,
        takeProfit: mapping.takeProfit ? raw[mapping.takeProfit] : null,
        lots: raw[mapping.lots] ?? "",
        fees: mapping.fees ? raw[mapping.fees] : 0,
        pnl: mapping.pnl ? raw[mapping.pnl] : null,
        entryMethod,
        sourceRef,
      },
      accountSize,
      sourceTimezone
    );

    if (!res.ok || !res.trade) {
      problems.push({
        rowNumber: idx + 1,
        raw,
        reasons: res.errors,
      });
      return;
    }

    const keys = buildDedupeKeys(res.trade);
    const inBatchDup = keys.ticketKey
      ? seenInBatchTickets.has(keys.ticketKey)
      : seenInBatchSigs.has(keys.signatureKey);

    if (inBatchDup || isDuplicateTrade(res.trade, existingTrades)) {
      duplicateTrades.push(res.trade);
      return;
    }

    if (keys.ticketKey) seenInBatchTickets.add(keys.ticketKey);
    seenInBatchSigs.add(keys.signatureKey);
    validTrades.push(res.trade);
  });

  return { validTrades, duplicateTrades, problems };
}

/**
 * Parses pasted MT4/MT5 text or HTML account statements into raw rows for preview.
 */
export function parseStatementTextOrHtml(input: string): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const trimmed = input.trim();
  if (!trimmed) return { headers: [], rows: [] };

  // HTML statement (e.g., MT4/MT5 DetailedStatement.htm)
  if (/<tr[\s>]/i.test(trimmed)) {
    const trMatches = trimmed.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
    const parsedRows: string[][] = [];
    for (const tr of trMatches) {
      const cellMatches = tr.match(/<(td|th)[^>]*>[\s\S]*?<\/\1>/gi) ?? [];
      const cells = cellMatches.map((c) =>
        c
          .replace(/<[^>]+>/g, " ")
          .replace(/&nbsp;/gi, " ")
          .replace(/\s+/g, " ")
          .trim()
      );
      if (cells.length >= 8) {
        parsedRows.push(cells);
      }
    }

    const headers = [
      "Ticket",
      "Open Time",
      "Type",
      "Lots",
      "Symbol",
      "Entry",
      "S/L",
      "T/P",
      "Close Time",
      "Exit",
      "Commission",
      "Profit",
    ];
    const rows: Record<string, string>[] = [];
    for (const cells of parsedRows) {
      const typeIdx = cells.findIndex((c) => /^(buy|sell)$/i.test(c));
      if (typeIdx === -1) continue;
      // Typical MT4 HTML: Ticket | Open Time | Type | Size | Item | Price | S/L | T/P | Close Time | Price | Commission | Taxes | Swap | Profit
      const rowObj: Record<string, string> = {
        Ticket: cells[0] ?? "",
        "Open Time": cells[1] ?? "",
        Type: cells[typeIdx] ?? "",
        Lots: cells[typeIdx + 1] ?? "",
        Symbol: cells[typeIdx + 2] ?? "",
        Entry: cells[typeIdx + 3] ?? "",
        "S/L": cells[typeIdx + 4] ?? "",
        "T/P": cells[typeIdx + 5] ?? "",
        "Close Time": cells[typeIdx + 6] ?? "",
        Exit: cells[typeIdx + 7] ?? "",
        Commission: cells[typeIdx + 8] ?? "0",
        Profit: cells[cells.length - 1] ?? "",
      };
      rows.push(rowObj);
    }
    return { headers, rows };
  }

  // Tab-separated or whitespace-separated plain text statement
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length > 0 && (lines[0].includes(",") || lines[0].includes("\t"))) {
    // Check if first line is headers or a raw MT4 tab-delimited trade row
    const firstCells = lines[0].split(/\t|,/);
    if (
      firstCells.some((c) => /^(symbol|type|ticket|lots|profit)$/i.test(c.trim()))
    ) {
      return parseCsvText(trimmed);
    }
  }

  const headers = [
    "Ticket",
    "Open Time",
    "Type",
    "Lots",
    "Symbol",
    "Entry",
    "S/L",
    "T/P",
    "Close Time",
    "Exit",
    "Profit",
  ];
  const rows: Record<string, string>[] = [];
  for (const line of lines) {
    const tokens = line.includes("\t")
      ? line.split("\t").map((s) => s.trim())
      : line.split(/\s{2,}|\s+(?=buy|sell)/i).map((s) => s.trim());

    // Fallback simple regex for MT4/MT5 copied rows: ticket date time type lots symbol entry sl tp close_date close_time exit ... profit
    const flatTokens = line.split(/\s+/);
    const dirIdx = flatTokens.findIndex((t) => /^(buy|sell)$/i.test(t));
    if (dirIdx >= 2 && flatTokens.length >= dirIdx + 6) {
      const ticket = flatTokens[0];
      const openTime = flatTokens.slice(1, dirIdx).join(" ");
      const type = flatTokens[dirIdx];
      const lots = flatTokens[dirIdx + 1];
      const symbol = flatTokens[dirIdx + 2];
      const entry = flatTokens[dirIdx + 3];
      const sl = flatTokens[dirIdx + 4] ?? "";
      const tp = flatTokens[dirIdx + 5] ?? "";
      const rest = flatTokens.slice(dirIdx + 6);
      let closeTime = "";
      let exit = "";
      let profit = "";
      if (rest.length >= 4) {
        closeTime = `${rest[0]} ${rest[1]}`;
        exit = rest[2];
        profit = rest[rest.length - 1];
      } else if (rest.length >= 1) {
        profit = rest[rest.length - 1];
      }
      rows.push({
        Ticket: ticket,
        "Open Time": openTime,
        Type: type,
        Lots: lots,
        Symbol: symbol,
        Entry: entry,
        "S/L": sl,
        "T/P": tp,
        "Close Time": closeTime,
        Exit: exit,
        Profit: profit,
      });
    } else if (tokens.length >= 6) {
      rows.push({
        Ticket: tokens[0] ?? "",
        "Open Time": tokens[1] ?? "",
        Type: tokens[2] ?? "",
        Lots: tokens[3] ?? "",
        Symbol: tokens[4] ?? "",
        Entry: tokens[5] ?? "",
        "S/L": tokens[6] ?? "",
        "T/P": tokens[7] ?? "",
        "Close Time": tokens[8] ?? "",
        Exit: tokens[9] ?? "",
        Profit: tokens[tokens.length - 1] ?? "",
      });
    }
  }
  return { headers, rows };
}

/**
 * Serializes problem rows back into downloadable CSV text (IMP-5).
 */
export function buildProblemRowsCsv(problems: ImportRowProblem[]): string {
  if (problems.length === 0) return "";
  const rawKeys = Object.keys(problems[0].raw);
  const headers = ["Row", "Error", ...rawKeys];
  const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.map(esc).join(","),
    ...problems.map((p) =>
      [
        String(p.rowNumber),
        p.reasons.join("; "),
        ...rawKeys.map((k) => p.raw[k] ?? ""),
      ]
        .map(esc)
        .join(",")
    ),
  ];
  return lines.join("\n");
}
