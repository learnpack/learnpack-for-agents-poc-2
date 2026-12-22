// Usage limits of the subscription the runs use. A session that hits one ends its turn with an error
// like "You've hit your session limit · resets 3:20pm (America/Montevideo)". The runner waits for the
// reset and retries the same turn, so a cut loses nothing.

const MARGIN_MS = 3 * 60_000;
const FALLBACK_MS = 30 * 60_000;

export function isUsageLimit(text: unknown): boolean {
  return /hit your [\w\s-]*limit|usage limit/i.test(String(text ?? ""));
}

/** Offset of a time zone from UTC at a given instant, in ms (e.g. -3 h for America/Montevideo). */
function zoneOffsetMs(timeZone: string, date: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(date)
      .map((p) => [p.type, Number(p.value)]),
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(date.getTime() / 1000) * 1000;
}

/** When to retry: the next "resets 3:20pm (Zone)" after now, plus a margin; 30 minutes if unreadable. */
export function resetTime(text: unknown, now = new Date(), localZone = Intl.DateTimeFormat().resolvedOptions().timeZone): Date {
  const m = /resets\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?:\s*\(([^)]+)\))?/i.exec(String(text ?? ""));
  if (!m) return new Date(now.getTime() + FALLBACK_MS);
  let hour = Number(m[1]) % 12;
  if (m[3].toLowerCase() === "pm") hour += 12;
  const minute = Number(m[2] ?? 0);
  let offset: number;
  try {
    offset = zoneOffsetMs(m[4] ?? localZone, now);
  } catch {
    return new Date(now.getTime() + FALLBACK_MS);
  }
  const inZone = new Date(now.getTime() + offset);
  let target = Date.UTC(inZone.getUTCFullYear(), inZone.getUTCMonth(), inZone.getUTCDate(), hour, minute) - offset;
  if (target <= now.getTime()) target += 24 * 60 * 60_000;
  return new Date(target + MARGIN_MS);
}
