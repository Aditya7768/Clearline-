export function getCurrencySymbol(currency: string): string {
  switch (currency) {
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    default:
      return "$";
  }
}

export function formatMoney(
  amount: number | null | undefined,
  currency = "USD",
  showPlus = true
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "—";
  }
  const sym = getCurrencySymbol(currency);
  const abs = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (amount < 0) return `-${sym}${abs}`;
  if (amount > 0 && showPlus) return `+${sym}${abs}`;
  return `${sym}${abs}`;
}

export function formatR(r: number | null | undefined, showPlus = true): string {
  if (r === null || r === undefined || !Number.isFinite(r)) return "—";
  const sign = r > 0 && showPlus ? "+" : "";
  return `${sign}${r.toFixed(2)}R`;
}

export function formatPct(
  val01: number | null | undefined,
  decimals = 1
): string {
  if (val01 === null || val01 === undefined || !Number.isFinite(val01)) {
    return "—";
  }
  return `${(val01 * 100).toFixed(decimals)}%`;
}

export function formatDateTimeInTz(
  isoUtc: string | null | undefined,
  timezone = "UTC"
): string {
  if (!isoUtc) return "Open";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: timezone,
    }).format(new Date(isoUtc));
  } catch {
    return isoUtc.slice(0, 16).replace("T", " ");
  }
}

export function formatTimeInTz(
  isoUtc: string,
  timezone = "UTC"
): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: timezone,
    }).format(new Date(isoUtc));
  } catch {
    return isoUtc.slice(11, 16);
  }
}

export function formatDurationMinutes(
  openTime: string,
  closeTime: string | null
): string {
  if (!closeTime) return "Open";
  const mins = Math.max(
    0,
    Math.round(
      (new Date(closeTime).getTime() - new Date(openTime).getTime()) / 60000
    )
  );
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

export function formatRelativeAge(
  isoUtc: string,
  nowMs: number
): string {
  const diffSec = Math.max(
    0,
    Math.round((nowMs - new Date(isoUtc).getTime()) / 1000)
  );
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function formatCountdown(targetIsoUtc: string, nowMs: number): string {
  const diffSec = Math.round(
    (new Date(targetIsoUtc).getTime() - nowMs) / 1000
  );
  if (diffSec <= 0) return "Released";
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  }
  return `${m}m ${String(s).padStart(2, "0")}s`;
}
