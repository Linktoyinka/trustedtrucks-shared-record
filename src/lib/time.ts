/**
 * The scenario runs on its own clock in Central European Time (UTC+1).
 * December has no daylight saving, so a fixed offset keeps formatting
 * identical on the server, in the browser and in tests.
 */
const OFFSET_MINUTES = 60;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n: number) => String(n).padStart(2, '0');

function toLocal(iso: string): Date {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error(`Invalid timestamp: ${iso}`);
  return new Date(ms + OFFSET_MINUTES * 60_000);
}

/** Adds minutes and returns an ISO string with the +01:00 offset. */
export function addMinutes(iso: string, minutes: number): string {
  const d = toLocal(new Date(Date.parse(iso) + minutes * 60_000).toISOString());
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00+01:00`
  );
}

/** "2 Dec 2026, 06:52 CET" */
export function formatStamp(iso: string): string {
  const d = toLocal(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())} CET`;
}

/** "2 Dec, 06:52" for dense lists. */
export function formatShort(iso: string): string {
  const d = toLocal(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${pad(d.getUTCHours())}:${pad(
    d.getUTCMinutes(),
  )}`;
}

/** "1 Jan 2027" */
export function formatDate(iso: string): string {
  const d = toLocal(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** The later of two scenario timestamps. */
export function later(a: string, b: string): string {
  return Date.parse(a) >= Date.parse(b) ? a : b;
}
