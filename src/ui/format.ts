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
  const s = a >= 1e6 ? (v / 1e6).toFixed(digits ?? (a >= 1e7 ? 1 : 2)) + ' M' : a >= 1e3 ? Math.round(v / 1e3) + ' k' : Math.round(v) + ' ';
  return cur === 'EUR' ? s.replace(/ $/, '') + ' ' + u : s + ' ' + u;
}

/** Money rounded to 100 kr / 10 € with dot thousands: "9.300 kr", "1.250 €". For monthly amounts. */
export function fmtMoneyExact(dkk: number, cur: Currency, eurDkk: number): string {
  const step = cur === 'EUR' ? 10 : 100;
  const v = Math.round(dkk / unitRate(cur, eurDkk) / step) * step;
  return (v === 0 ? 0 : v).toLocaleString('da-DK') + ' ' + unitSymbol(cur);
}

/** Axis tick labels in display units: 2000000 → "2M", 500000 → "500k". */
export const axisFmt = (v: number): string | number => {
  const a = Math.abs(v);
  return a >= 1e6 ? v / 1e6 + 'M' : a >= 1e3 ? v / 1e3 + 'k' : v;
};

/** Whole percent with no decimals for KPI text: 0.873 → "87%". */
export const fmtPct = (x: number): string => Math.round(x * 100) + '%';

/** A decimal with a comma, up to `max` decimals, no trailing zeros: 2.5 → "2,5". */
export function fmtDecimal(v: number, max = 2): string {
  return String(+v.toFixed(max)).replace('.', ',');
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
  /** A row's DKK amount in the chosen basis (deflated when real), still DKK. */
  basis: (r: YearRow, dkk: number) => number;
  /** A row's DKK amount in the chosen basis and display currency (for chart data). */
  disp: (r: YearRow, dkk: number) => number;
  basisLabel: string;
}

export function makeView(cur: Currency, real: boolean, eurDkk: number): View {
  const rate = unitRate(cur, eurDkk);
  const basis = (r: YearRow, x: number) => (real ? x / r.deflator : x);
  return {
    cur, real, eurDkk, rate,
    money: (dkk, digits) => fmtMoney(dkk, cur, eurDkk, digits),
    exact: dkk => fmtMoneyExact(dkk, cur, eurDkk),
    basis,
    disp: (r, x) => basis(r, x) / rate,
    basisLabel: real ? "today's money" : 'nominal',
  };
}
