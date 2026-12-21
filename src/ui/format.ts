// Formatting and parsing. Pure functions: the engine works in DKK, these convert at the edges.
import type { YearRow } from '../engine';
import type { NumKind } from './schema';

export type Currency = 'EUR' | 'DKK';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, c => ESC[c]);

/** DKK per display unit. */
export const unitRate = (cur: Currency, eurDkk: number): number => (cur === 'EUR' ? eurDkk : 1);
export const unitSymbol = (cur: Currency): string => (cur === 'EUR' ? '€' : 'kr');

/** Compact money: "1.49 M €", "640 k €", "26.4 M kr". */
export function fmtMoney(dkk: number, cur: Currency, eurDkk: number, digits?: number): string {
  const v = dkk / unitRate(cur, eurDkk), a = Math.abs(v), u = unitSymbol(cur);
  // decimal comma, a real minus sign (−), no "−0"
  let s = a >= 1e6 ? (v / 1e6).toFixed(digits ?? (a >= 1e7 ? 1 : 2)).replace('.', ',') + ' M' : a >= 1e3 ? Math.round(v / 1e3) + ' k' : Math.round(v) + ' ';
  s = s.replace(/^-(?=0(,0*)? )/, '').replace(/^-/, '−');
  return cur === 'EUR' ? s.replace(/ $/, '') + ' ' + u : s + ' ' + u;
}

/** Money rounded to 100 kr / 10 € with dot thousands: "9.300 kr", "1.250 €". For monthly amounts. */
export function fmtMoneyExact(dkk: number, cur: Currency, eurDkk: number): string {
  const step = cur === 'EUR' ? 10 : 100;
  const v = Math.round(dkk / unitRate(cur, eurDkk) / step) * step;
  return (v === 0 ? 0 : v).toLocaleString('da-DK').replace(/^[-\u2212]/, '−') + ' ' + unitSymbol(cur);
}

/** Axis tick labels in display units: 2000000 → "2 M", 1500000 → "1,5 M", −600000 → "−600 k". */
export const axisFmt = (v: number): string | number => {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  return a >= 1e6 ? `${sign}${fmtDecimal(a / 1e6)} M` : a >= 1e3 ? `${sign}${fmtDecimal(a / 1e3)} k` : v < 0 ? `−${a}` : v;
};

/** Whole percent with no decimals for KPI text: 0.873 → "87%". */
export const fmtPct = (x: number): string => Math.round(x * 100) + '%';

/** A decimal with a comma, up to `max` decimals, no trailing zeros: 2.5 → "2,5". */
export function fmtDecimal(v: number, max = 2): string {
  return String(+v.toFixed(max)).replace('.', ',');
}

/** An ISO date shown the Danish way: '2028-03-01' → "01.03.2028". */
export function fmtDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

/**
 * Reads a typed date, day first: "1.3.2028", "01-03-2028", "01/03/2028", or ISO "2028-03-01".
 * Returns the ISO date, or null when it is not a real calendar date.
 */
export function parseDate(text: string): string | null {
  const t = String(text).trim();
  let y: number, mo: number, d: number;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})[.\-/ ](\d{1,2})[.\-/ ](\d{4})$/.exec(t))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Parses a typed number, European style. For money and whole numbers a dot is a thousands
 * separator ("700.000"); for percentages and plain decimals a lone dot is a decimal point
 * ("2.5" and "2,5" both mean 2.5) unless a comma is also present ("1.234,5").
 */
export function parseNumber(text: string, kind: NumKind): number {
  let s = String(text).trim().replace(/[\s %€]|kr/gi, '');
  if (kind === 'money' || kind === 'int' || s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  s = s.replace(/[^\d.\-]/g, '');
  return s === '' ? NaN : Number(s);
}

/** How a stored engine value is shown in its input box. */
export function formatInput(v: number, kind: NumKind, cur: Currency, eurDkk: number): string {
  if (kind === 'money') return Math.round(v / unitRate(cur, eurDkk)).toLocaleString('da-DK');
  if (kind === 'pct') return fmtDecimal(v * 100);
  if (kind === 'num') return fmtDecimal(v);
  return String(v);
}

/** Converts what the user typed (display units) to the engine value. */
export function inputToEngine(n: number, kind: NumKind, cur: Currency, eurDkk: number): number {
  if (kind === 'money') return n * unitRate(cur, eurDkk);
  if (kind === 'pct') return n / 100;
  return n;
}

/** Display settings: currency and real vs. nominal. */
export interface View {
  cur: Currency; real: boolean; eurDkk: number;
  /** DKK per display unit. */
  rate: number;
  /** Compact money label for a DKK amount already in the chosen basis. */
  money: (dkk: number, digits?: number) => string;
  /** Money rounded to 100 kr / 10 €, for monthly amounts. */
  exact: (dkk: number) => string;
  /** A balance in the chosen basis (deflated by the price level on its date when real), still DKK. */
  basis: (r: { deflator: number }, dkk: number) => number;
  /** A balance in the chosen basis and display currency (for chart data). */
  disp: (r: { deflator: number }, dkk: number) => number;
  /** A year's flow (income, costs, taxes) in the chosen basis: deflated by that year's price level. */
  flow: (r: YearRow, dkk: number) => number;
  /** A year's flow in the chosen basis and display currency. */
  dispFlow: (r: YearRow, dkk: number) => number;
  basisLabel: string;
}

/** The net worth goal's short name: "1 M€" unless set, else the amount ("5 M kr", "750 k €"). */
export const goalName = (I: { goal?: number }, v: Pick<View, 'money'>): string => ((I.goal ?? 0) > 0 ? v.money(I.goal!).replace(/,0+ M/, ' M') : '1 M€');

export function makeView(cur: Currency, real: boolean, eurDkk: number): View {
  const rate = unitRate(cur, eurDkk);
  const basis = (r: { deflator: number }, x: number) => (real ? x / r.deflator : x);
  const flow = (r: YearRow, x: number) => (real ? x / r.priceIndex : x);
  return {
    cur, real, eurDkk, rate,
    money: (dkk, digits) => fmtMoney(dkk, cur, eurDkk, digits),
    exact: dkk => fmtMoneyExact(dkk, cur, eurDkk),
    basis,
    disp: (r, x) => basis(r, x) / rate,
    flow,
    dispFlow: (r, x) => flow(r, x) / rate,
    basisLabel: real ? "today's money" : 'nominal',
  };
}

/**
 * The footer's line on which year's tax rules the plan uses. `rulesYear` is the year of the newest built-in
 * amounts; a plan starting later runs on them, indexed, until that year's are added.
 */
export function rulesAsOf(startYear: number, rulesYear: number): { text: string; behind: boolean } {
  if (startYear < rulesYear) return { text: `Tax rules: ${startYear} and ${rulesYear}.`, behind: false };
  if (startYear === rulesYear) return { text: `Tax rules: ${rulesYear}.`, behind: false };
  return { text: `Tax rules for ${startYear} are not in the app yet: it uses ${rulesYear}'s amounts, indexed by the rate you set.`, behind: true };
}
