// Dates as typed and stepped in the date fields: dd.mm.yyyy, short forms, and the calendar's month grid. Pure.
import { parseDate } from './format';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** Days in a month (m 1–12). */
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const valid = (y: number, m: number, d: number) => y >= 1000 && y <= 9999 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);

/** "dd.mm.yyyy" for an ISO date. */
export const dmy = (isoDate: string) => `${isoDate.slice(8, 10)}.${isoDate.slice(5, 7)}.${isoDate.slice(0, 4)}`;

/**
 * A two-digit year: this century up to 30 years ahead, else the last ("35" is 2035 and "90" is 1990 in 2026).
 * `thisYear` is the calendar year today.
 */
export const fullYear = (yy: number, thisYear: number) => {
  const c = Math.floor(thisYear / 100) * 100;
  return c + yy <= thisYear + 30 ? c + yy : c - 100 + yy;
};

/**
 * A typed date in any short form, as ISO, or null:
 * - dd.mm.yyyy (also with a comma, -, / or spaces between, and two-digit years), ddmmyyyy, ISO yyyy-mm-dd;
 * - mm.yyyy: the 1st of that month;
 * - yyyy: that year, keeping the day and month of `prev` (the date before), or 1 January.
 */
export function parseLooseDate(text: string, prev: string | null, thisYear: number): string | null {
  const t = String(text).trim();
  if (!t) return null;
  const exact = parseDate(t);
  if (exact) return exact;
  let m = /^(\d{1,2})[.,\-/ ]+(\d{1,2})[.,\-/ ]+(\d{2}|\d{4})$/.exec(t);
  if (m) {
    const y = m[3].length === 2 ? fullYear(+m[3], thisYear) : +m[3];
    return valid(y, +m[2], +m[1]) ? iso(y, +m[2], +m[1]) : null;
  }
  if ((m = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) return valid(+m[3], +m[2], +m[1]) ? iso(+m[3], +m[2], +m[1]) : null;
  if ((m = /^(\d{1,2})[.,\-/ ]+(\d{4})$/.exec(t))) return valid(+m[2], +m[1], 1) ? iso(+m[2], +m[1], 1) : null;
  if ((m = /^(\d{4})$/.exec(t))) {
    const y = +m[1], pm = prev ? +prev.slice(5, 7) : 1, pd = prev ? +prev.slice(8, 10) : 1;
    return valid(y, pm, 1) ? iso(y, pm, Math.min(pd, daysIn(y, pm))) : null;
  }
  return null;
}

export type DatePart = 'd' | 'm' | 'y';

/** Which part of "dd.mm.yyyy" the caret is in. */
export const partAt = (caret: number): DatePart => (caret <= 2 ? 'd' : caret <= 5 ? 'm' : 'y');

/**
 * A date moved by `n` days, months or years, kept within [min, max]. Months and years keep the day of the month
 * where it exists (31 January + 1 month is 28 or 29 February).
 */
export function stepDate(isoDate: string, part: DatePart, n: number, min: string, max: string): string {
  let y = +isoDate.slice(0, 4), m = +isoDate.slice(5, 7), d = +isoDate.slice(8, 10);
  if (part === 'd') {
    const t = new Date(Date.UTC(y, m - 1, d + n));
    y = t.getUTCFullYear(); m = t.getUTCMonth() + 1; d = t.getUTCDate();
  } else {
    const k = (y * 12 + m - 1) + (part === 'm' ? n : 12 * n);
    y = Math.floor(k / 12); m = (k % 12) + 1; d = Math.min(d, daysIn(y, m));
  }
  const out = iso(y, m, d);
  return out < min ? min : out > max ? max : out;
}

/** The weeks of a month for the calendar, Monday first: ISO dates, null outside the month. */
export function monthGrid(y: number, m: number): (string | null)[][] {
  const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // 0 = Monday
  const cells: (string | null)[] = [...Array(first).fill(null), ...Array.from({ length: daysIn(y, m) }, (_, i) => iso(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
