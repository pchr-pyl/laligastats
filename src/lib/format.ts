const MISSING = "—";

function isValidNumber(val: number | null | undefined): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

/**
 * Formats any floating-point metric strictly to 2 decimal places.
 * Returns '—' on null, undefined, or NaN.
 */
export function formatDecimal(val: number | null | undefined): string {
  if (!isValidNumber(val)) return MISSING;
  const normalized = Object.is(val, -0) || Math.abs(val) < 0.0005 ? 0 : val;
  return normalized.toFixed(2);
}

/**
 * Formats a signed floating-point metric strictly to 2 decimal places.
 * Examples: '+1.25', '-0.42', '0.00'.
 */
export function formatSignedDecimal(val: number | null | undefined): string {
  if (!isValidNumber(val)) return MISSING;
  if (Math.abs(val) < 0.005) return "0.00";
  const prefix = val > 0 ? "+" : "";
  return `${prefix}${val.toFixed(2)}`;
}

/**
 * Formats a percentage strictly to 2 decimal places (expects 0-100 scale, e.g. 66.67 -> '66.67%').
 */
export function formatPercent(val: number | null | undefined): string {
  if (!isValidNumber(val)) return MISSING;
  const normalized = Object.is(val, -0) || Math.abs(val) < 0.0005 ? 0 : val;
  return `${normalized.toFixed(2)}%`;
}

/**
 * Formats an integer count without decimal places (never '.00').
 */
export function formatInt(val: number | null | undefined): string {
  if (!isValidNumber(val)) return MISSING;
  const rounded = Math.round(val);
  return rounded.toLocaleString("en-US");
}

/**
 * Formats a signed integer count (e.g. '+12', '-4', '0').
 */
export function formatSignedInt(val: number | null | undefined): string {
  if (!isValidNumber(val)) return MISSING;
  const rounded = Math.round(val);
  if (rounded === 0) return "0";
  return rounded > 0
    ? `+${rounded.toLocaleString("en-US")}`
    : rounded.toLocaleString("en-US");
}

/**
 * Formats EUR currency values cleanly (e.g. '€12.50M', '€240K', '€850').
 */
export function formatCurrencyEur(val: number | null | undefined): string {
  if (!isValidNumber(val)) return MISSING;
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);

  if (abs >= 1_000_000_000) {
    return `${sign}€${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}€${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}€${Math.round(abs / 1_000).toLocaleString("en-US")}K`;
  }
  return `${sign}€${Math.round(abs).toLocaleString("en-US")}`;
}

/**
 * Formats match kickoff times in Bangkok Time (ICT / UTC+7).
 * Accepts ISO timestamps, 'HH:MM', 'HH:MM UTC', or pre-formatted BKK time strings.
 */
export function formatBkkTime(timeUtcOrBkk: string | null | undefined): string {
  if (!timeUtcOrBkk) return MISSING;
  const trimmed = timeUtcOrBkk.trim();
  if (!trimmed) return MISSING;

  // Already a clean HH:MM string (assume pre-converted BKK unless explicitly marked UTC/Z)
  const hhmmOnly = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hhmmOnly) {
    const h = hhmmOnly[1].padStart(2, "0");
    return `${h}:${hhmmOnly[2]}`;
  }

  // Explicitly marked UTC HH:MM
  const hhmmUtc = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:UTC|GMT|Z)$/i);
  if (hhmmUtc) {
    const utcHour = Number(hhmmUtc[1]);
    const bkkHour = (utcHour + 7) % 24;
    return `${String(bkkHour).padStart(2, "0")}:${hhmmUtc[2]}`;
  }

  // Parse full ISO timestamp into Asia/Bangkok
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Bangkok",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(parsed);
    } catch {
      const utcMs = parsed.getTime() + 7 * 60 * 60 * 1000;
      const d = new Date(utcMs);
      return `${String(d.getUTCHours()).padStart(2, "0")}:${String(
        d.getUTCMinutes()
      ).padStart(2, "0")}`;
    }
  }

  return trimmed;
}

/**
 * Resolves a match kickoff into a single UTC Date instant from date + UTC/BKK time.
 * Both Bangkok date and Bangkok time must be rendered from this same instant so
 * post-midnight ICT kickoffs (00:00–06:59 ICT) roll over to the correct Bangkok day.
 */
export function resolveKickoffDate(
  dateStr?: string | null,
  timeUtc?: string | null,
  timeBkk?: string | null
): Date | null {
  if (!dateStr) return null;
  const trimmedDate = dateStr.trim();
  if (!trimmedDate) return null;

  if (trimmedDate.includes("T")) {
    const parsed = new Date(trimmedDate);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const ymdMatch = trimmedDate.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (!ymdMatch) {
    const parsed = new Date(trimmedDate);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const ymd = ymdMatch[1];

  const utcStr = timeUtc?.trim() || "";
  const utcMatch = utcStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(?:UTC|GMT|Z))?$/i);
  if (utcMatch) {
    const hh = String(Number(utcMatch[1])).padStart(2, "0");
    const mm = utcMatch[2];
    const ss = utcMatch[3] || "00";
    const d = new Date(`${ymd}T${hh}:${mm}:${ss}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const bkkStr = timeBkk?.trim() || "";
  const bkkMatch = bkkStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (bkkMatch) {
    const bkkHour = Number(bkkMatch[1]);
    const mm = bkkMatch[2];
    const ss = bkkMatch[3] || "00";
    // European La Liga kickoffs are 08:00–23:59 UTC:
    // 00:00–06:59 ICT corresponds to 17:00–23:59 UTC on `ymd` (which is `ymd + 1 day` in Asia/Bangkok).
    const utcHour = bkkHour < 7 ? bkkHour + 17 : bkkHour - 7;
    const d = new Date(`${ymd}T${String(utcHour).padStart(2, "0")}:${mm}:${ss}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Date-only fallback (noon UTC keeps the same calendar date in Asia/Bangkok)
  const fallback = new Date(`${ymd}T12:00:00Z`);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Formats a match date in Asia/Bangkok timezone using the resolved kickoff instant.
 */
export function formatBkkDate(
  dateStr?: string | null,
  lang: "en" | "th" = "en",
  timeUtc?: string | null,
  timeBkk?: string | null
): string {
  if (!dateStr) return MISSING;
  const instant = resolveKickoffDate(dateStr, timeUtc, timeBkk);
  if (!instant) return dateStr;

  try {
    return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", {
      timeZone: "Asia/Bangkok",
      day: "numeric",
      month: "short",
      year: "2-digit",
    }).format(instant);
  } catch {
    return dateStr;
  }
}

/**
 * Formats both date and kickoff time from the same Asia/Bangkok instant.
 * Example (EN): '12 Dec 26 · 03:00 ICT' | (TH): '12 ธ.ค. 69 · 03:00 น.'
 */
export function formatBkkDateTime(
  dateStr?: string | null,
  lang: "en" | "th" = "en",
  timeUtc?: string | null,
  timeBkk?: string | null
): string {
  if (!dateStr) return MISSING;
  const instant = resolveKickoffDate(dateStr, timeUtc, timeBkk);
  if (!instant) return dateStr;

  const datePart = formatBkkDate(dateStr, lang, timeUtc, timeBkk);
  const hasExplicitTime =
    Boolean(timeUtc && timeUtc.trim()) ||
    Boolean(timeBkk && timeBkk.trim()) ||
    dateStr.includes("T");

  if (!hasExplicitTime) {
    return datePart;
  }

  let timePart = "";
  try {
    timePart = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bangkok",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(instant);
  } catch {
    const d = new Date(instant.getTime() + 7 * 60 * 60 * 1000);
    timePart = `${String(d.getUTCHours()).padStart(2, "0")}:${String(
      d.getUTCMinutes()
    ).padStart(2, "0")}`;
  }

  return lang === "th" ? `${datePart} · ${timePart} น.` : `${datePart} · ${timePart} ICT`;
}

/**
 * Formats an ISO date string ('YYYY-MM-DD') into a concise bilingual display string.
 */
export function formatDateShort(
  dateStr: string | null | undefined,
  lang: "en" | "th" = "en"
): string {
  if (!dateStr) return MISSING;
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;

  try {
    return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "2-digit",
    }).format(parsed);
  } catch {
    return dateStr;
  }
}

/**
 * Validates that an external URL uses an explicit http:// or https:// scheme.
 */
export function isSafeExternalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed);
}
