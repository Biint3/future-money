// Field schema for the input form: labels, units, groups and validation bounds.
// Pure (no DOM) so the bounds and cross-field checks are unit-tested.
// Bounds are in engine units: DKK for money, decimals for percentages.
import { DEFAULTS, TAX_SYSTEM_NAMES, type Inputs, type DepotMode } from '../engine';

type KeysOfType<T, V> = { [K in keyof T]-?: T[K] extends V ? K : never }[keyof T];
export type NumKey = KeysOfType<Inputs, number>;
export type BoolKey = KeysOfType<Inputs, boolean>;

/** int: whole number; money: DKK shown in the chosen currency; pct: decimal shown ×100; num: plain decimal. */
export type NumKind = 'int' | 'money' | 'pct' | 'num';

export interface NumField { key: NumKey; label: string; kind: NumKind; min: number; max: number }
export interface BoolField { key: BoolKey; label: string; kind: 'bool' }
export interface SelField { key: 'depotMode'; label: string; kind: 'sel'; options: ReadonlyArray<readonly [DepotMode, string]> }
export type Field = NumField | BoolField | SelField;
export interface FieldGroup { title: string; open: boolean; fields: Field[] }

const M = 1e6;
const num = (key: NumKey, label: string, kind: NumKind, min: number, max: number): NumField => ({ key, label, kind, min, max });
const bool = (key: BoolKey, label: string): BoolField => ({ key, label, kind: 'bool' });

export const GROUPS: FieldGroup[] = [
  { title: 'Timeline', open: true, fields: [
    num('startYear', 'Start year', 'int', 2020, 2100),
    num('startAge', 'Age at start', 'int', 16, 100),
    num('retireAge', 'Retirement age', 'int', 16, 110),
    num('endAge', 'Plan until age', 'int', 17, 110),
  ] },
  { title: 'Income & pension', open: true, fields: [
    num('salary', 'Gross salary per year', 'money', 0, 100 * M),
    num('salaryGrowth', 'Salary growth per year', 'pct', -0.1, 0.2),
    num('pensionOwn', 'Own pension contribution', 'pct', 0, 0.5),
    num('pensionEmployer', 'Employer pension contribution', 'pct', 0, 0.5),
    num('payoutAge', 'Pension payout starts at age', 'int', 40, 100),
    num('payoutYears', 'Payout period (years)', 'int', 1, 50),
    num('statePension', "State pension (folkepension) per month, today's money", 'money', 0, 100_000),
    num('statePensionAge', 'State pension age', 'int', 60, 80),
  ] },
  { title: 'Spending', open: false, fields: [
    num('living', 'Living costs per month (excl. housing)', 'money', 0, M),
    num('yearly', 'Yearly costs (travel, sport)', 'money', 0, 10 * M),
    num('rent', 'Rent + utilities per month (before buying)', 'money', 0, M),
    num('retireSpend', 'Spending in retirement vs. now', 'pct', 0, 2),
  ] },
  { title: 'Savings & investing', open: false, fields: [
    num('cash', 'Cash today', 'money', 0, 1000 * M),
    num('ask', 'ASK (aktiesparekonto, share savings account) today', 'money', 0, 1000 * M),
    num('depot', 'Free investment account (frie midler) today', 'money', 0, 1000 * M),
    num('pension', 'Pension savings today', 'money', 0, 1000 * M),
    num('invest', 'Monthly investing', 'money', 0, M),
    num('investGrowth', 'Increase in monthly investing per year', 'pct', -0.2, 0.5),
    num('bufferMonths', 'Cash buffer (months of spending)', 'num', 0, 60),
    bool('sweep', 'Invest cash above the buffer'),
    { key: 'depotMode', label: 'Free account taxed as', kind: 'sel', options: [
      ['lager', 'Yearly on gains (ETFs, lagerbeskatning)'],
      ['realisation', 'When sold (shares, realisation)'],
    ] },
  ] },
  { title: 'Home purchase', open: true, fields: [
    bool('buy', 'Buy a home'),
    num('buyYear', 'Purchase year', 'int', 2020, 2150),
    num('price', 'Price', 'money', 0, 1000 * M),
    num('downPct', 'Down payment', 'pct', 0, 1),
    num('mortgagePct', 'Realkredit loan (mortgage credit) share', 'pct', 0, 1),
    num('mortgageRate', 'Mortgage interest', 'pct', -0.01, 0.2),
    num('bidrag', 'Bidragssats (lender margin)', 'pct', 0, 0.03),
    num('mortgageTerm', 'Mortgage term (years)', 'int', 1, 40),
    num('ioYears', 'Interest-only years', 'int', 0, 40),
    num('bankRate', 'Bank loan interest', 'pct', 0, 0.3),
    num('bankTerm', 'Bank loan term (years)', 'int', 1, 40),
    num('appreciation', 'Home price growth per year', 'pct', -0.1, 0.2),
    num('ownerCosts', 'Fællesudgifter (association charges) + insurance per month', 'money', 0, M),
    num('utilities', 'Utilities per month after buying', 'money', 0, M),
    num('maintenance', 'Maintenance per year (% of value)', 'pct', 0, 0.1),
    num('landShare', 'Land share of value', 'pct', 0, 1),
    num('grundPromille', 'Grundskyld (land tax) ‰ of land value', 'num', 0, 40),
    num('otherClosing', 'Other buying costs (lawyer, fees)', 'money', 0, 10 * M),
  ] },
  { title: 'Markets', open: false, fields: [
    num('inflation', 'Inflation', 'pct', -0.05, 0.2),
    num('eqReturn', 'Stock return per year', 'pct', -0.1, 0.3),
    num('eqVol', 'Stock volatility', 'pct', 0, 1),
    num('penReturn', 'Pension return per year', 'pct', -0.1, 0.3),
    num('penVol', 'Pension volatility', 'pct', 0, 1),
    num('cashRate', 'Cash interest', 'pct', -0.05, 0.2),
    num('swr', 'Safe withdrawal rate', 'pct', 0.005, 0.2),
    num('retCorr', 'Stock–pension return correlation (−1 to 1)', 'num', -1, 1),
    num('eurDkk', 'DKK per €', 'num', 1, 20),
  ] },
  { title: 'Tax', open: false, fields: [
    num('kommune', 'Kommuneskat (municipal tax)', 'pct', 0, 0.4),
    num('kirke', 'Kirkeskat (church tax)', 'pct', 0, 0.03),
    num('thresholdIndex', 'Yearly indexation of tax thresholds', 'pct', -0.05, 0.2),
    num('flatIncome', 'Flat system: income tax', 'pct', 0, 0.9),
    num('flatGains', 'Flat system: tax on gains', 'pct', 0, 0.9),
  ] },
];

export const FIELDS: Field[] = GROUPS.flatMap(g => g.fields);
export const FIELD_BY_KEY = new Map<keyof Inputs, Field>(FIELDS.map(f => [f.key, f]));

/** Why a value is not accepted for a field, or null when it is. */
export function fieldError(f: Field, v: unknown): 'type' | 'int' | 'min' | 'max' | null {
  if (f.kind === 'bool') return typeof v === 'boolean' ? null : 'type';
  if (f.kind === 'sel') return f.options.some(([o]) => o === v) ? null : 'type';
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'type';
  if (f.kind === 'int' && !Number.isInteger(v)) return 'int';
  // tolerate float noise from the % conversion (e.g. 7 / 100)
  const eps = 1e-9 * Math.max(1, Math.abs(f.max - f.min));
  if (v < f.min - eps) return 'min';
  if (v > f.max + eps) return 'max';
  return null;
}

export interface Issue { level: 'error' | 'warn'; keys: (keyof Inputs)[]; msg: string }

/**
 * Checks across fields. 'error' means the model cannot run with these values (the change is refused);
 * 'warn' means the model runs but the result is probably not what was meant.
 */
export function crossChecks(I: Inputs): Issue[] {
  const out: Issue[] = [];
  if (I.endAge <= I.startAge) out.push({ level: 'error', keys: ['endAge', 'startAge'], msg: '"Plan until age" must be later than "Age at start".' });
  if (I.retireAge > I.endAge) out.push({ level: 'warn', keys: ['retireAge'], msg: 'Retirement age is after the end of the plan, so retirement is never modelled.' });
  if (I.payoutAge > I.endAge) out.push({ level: 'warn', keys: ['payoutAge'], msg: 'Pension payouts start after the end of the plan, so the pension is never paid out.' });
  if (I.buy) {
    const lastYear = I.startYear + I.endAge - I.startAge;
    if (I.buyYear < I.startYear || I.buyYear > lastYear)
      out.push({ level: 'warn', keys: ['buyYear'], msg: `The purchase year is outside ${I.startYear}–${lastYear}, so no home is bought.` });
    if (I.downPct + I.mortgagePct > 1 + 1e-9)
      out.push({ level: 'warn', keys: ['downPct', 'mortgagePct'], msg: 'Down payment plus realkredit loan is more than 100% of the price: you pay for more than the home costs.' });
    if (I.downPct < 0.05 - 1e-9)
      out.push({ level: 'warn', keys: ['downPct'], msg: 'Danish rules require at least 5% udbetaling (down payment) of your own money.' });
    if (I.mortgagePct > 0.8 + 1e-9)
      out.push({ level: 'warn', keys: ['mortgagePct'], msg: 'Realkredit loans for a home are limited to 80% of its value; the rest is normally a bank loan.' });
    if (I.mortgagePct > 0 && I.ioYears >= I.mortgageTerm)
      out.push({ level: 'warn', keys: ['ioYears'], msg: 'The interest-only period covers the whole mortgage term, so the loan is never repaid.' });
  }
  return out;
}

/**
 * Builds valid inputs from anything (e.g. localStorage): unknown keys are dropped and
 * values of the wrong type or out of bounds fall back to the default.
 */
export function sanitizeInputs(raw: unknown, defaults: Inputs = DEFAULTS): Inputs {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Inputs = { ...defaults };
  const w = out as unknown as Record<string, unknown>;
  for (const f of FIELDS) if (f.key in src && fieldError(f, src[f.key]) === null) w[f.key] = src[f.key];
  if (typeof src.taxSystem === 'string' && src.taxSystem in TAX_SYSTEM_NAMES) out.taxSystem = src.taxSystem as Inputs['taxSystem'];
  if (crossChecks(out).some(i => i.level === 'error')) { out.startAge = defaults.startAge; out.endAge = defaults.endAge; }
  return out;
}
