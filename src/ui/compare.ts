// Compare plans (scenarios, a saved plan re-run from today, the plan without an event): key figures side by side. Pure, unit-tested.
import { milestones, run, type Inputs, type RunResult } from '../engine';
import { goalName } from './format';

/** A saved plan's inputs re-run from today's date, so both plans share the same axis. */
export const rerunFrom = (saved: Inputs, startDate: string): RunResult => run({ ...saved, startDate }, { points: true });

export interface DiffRow {
  label: string; a: number | null; b: number | null; kind: 'money' | 'age';
  /** What a missing age means in each plan ("no debt", "not reached"). */
  naA?: string; naB?: string;
}

/** A plan that never becomes debt-free: it has no debt, or the debt outlasts the plan. */
const debtNa = (R: RunResult) => (R.years.some(y => y.debt > 1) ? 'not in plan' : 'no debt');

/** Net worth at the current plan's retirement age and at its end age (in today's money if `real`), FI and debt-free ages. */
export function scenarioDiff(a: RunResult, b: RunResult, real: boolean): DiffRow[] {
  const I = a.inputs;
  const nw = (R: RunResult, age: number) => {
    const r = R.years.find(y => y.age === age);
    return r ? (real ? r.netWorth / r.deflator : r.netWorth) : null;
  };
  const ma = milestones(a, real), mb = milestones(b, real);
  return [
    { label: `Net worth at ${I.retireAge}`, a: nw(a, I.retireAge), b: nw(b, I.retireAge), kind: 'money' },
    { label: `Net worth at ${I.endAge}`, a: nw(a, I.endAge), b: nw(b, I.endAge), kind: 'money' },
    { label: 'Financial independence at age', a: ma.fiAge, b: mb.fiAge, kind: 'age', naA: 'not reached', naB: 'not reached' },
    { label: 'Debt-free at age', a: ma.debtFree, b: mb.debtFree, kind: 'age', naA: debtNa(a), naB: debtNa(b) },
  ];
}

// ---- several plans side by side, against the first (the baseline) ----

/** A plan in the side-by-side table: its run and, once its markets are simulated, the chance its money lasts. */
export interface SidePlan { id: string; name: string; res: RunResult; chance: number | null; frozen?: boolean }
/** One cell: the value, and against the first plan an arrow and the difference (`better` null: the same). */
export interface SideCell { text: string; delta: { text: string; better: boolean | null } | null }
export interface SideRow { label: string; cells: SideCell[] }

const yrs = (n: number) => `${n} year${n === 1 ? '' : 's'}`;

/**
 * Key figures of each plan, with differences from the first: net worth at an age (the plan being
 * edited's retirement age) and at the end, the age net worth reaches 1 M€, financial independence,
 * debt-free, taxes paid from today to the end, and the chance the money lasts. In today's money if `real`.
 * `onAge`: say in the label that `atAge` is the retirement age of the plan you're on, when the plans differ.
 */
export function sideBySide(plans: SidePlan[], atAge: number, real: boolean, money: (dkk: number) => string, onAge = false): SideRow[] {
  const endAge = plans[0].res.inputs.endAge;
  const nw = (R: RunResult, age: number) => { const r = R.years.find(y => y.age === age); return r ? (real ? r.netWorth / r.deflator : r.netWorth) : null; };
  const taxes = (R: RunResult) => R.years.reduce((t, r) => t + (r.incomeTax + r.shareTax + r.askTax + r.palTax + r.propTax + (r.wealthTax ?? 0)) / (real ? r.priceIndex : 1), 0);
  const ms = plans.map(p => milestones(p.res, real));
  // `neutral`: a difference with no better or worse (taxes: less tax can also mean less income)
  const moneyRow = (label: string, get: (i: number) => number | null, neutral = false): SideRow => ({
    label,
    cells: plans.map((_, i) => {
      const v = get(i), b = get(0);
      if (v === null) return { text: '–', delta: null };
      if (i === 0 || b === null) return { text: money(v), delta: null };
      const d = v - b, shown = money(Math.abs(d));
      if (/^0\b/.test(shown)) return { text: money(v), delta: { text: 'same', better: null } };
      if (neutral) return { text: money(v), delta: { text: `${d > 0 ? '+' : '−'}${shown}`, better: null } };
      return { text: money(v), delta: { text: `${d > 0 ? '▲ +' : '▼ −'}${shown}`, better: d > 0 } };
    }),
  });
  const ageRow = (label: string, get: (i: number) => number | null, na: (i: number) => string): SideRow => ({
    label,
    cells: plans.map((_, i) => {
      const v = get(i), b = get(0), text = v === null ? na(i) : String(v);
      if (i === 0) return { text, delta: null };
      if (v === b) return { text, delta: { text: 'same', better: null } };
      if (v !== null && b !== null) return { text, delta: v < b ? { text: `▲ ${yrs(b - v)} earlier`, better: true } : { text: `▼ ${yrs(v - b)} later`, better: false } };
      return { text, delta: v !== null ? { text: '▲ reached', better: true } : { text: '▼ not reached', better: false } };
    }),
  });
  const notBy = () => `not by ${endAge}`;
  const rows = [
    // whose retirement age it is, when the plans retire at different ages
    moneyRow(`Net worth at ${atAge}${onAge && plans.some(p => p.res.inputs.retireAge !== atAge) ? ', when the plan you\'re on retires' : ''}`, i => nw(plans[i].res, atAge)),
    moneyRow(`Net worth at ${endAge}`, i => nw(plans[i].res, endAge)),
    // each plan's own goal; the first plan's names the row
    ageRow(`Net worth reaches ${goalName(plans[0].res.inputs, { money })} at`, i => ms[i].millionEur, notBy),
    ageRow('Financially independent at', i => ms[i].fiAge, notBy),
    ageRow('Debt-free at', i => ms[i].debtFree, i => (debtNa(plans[i].res) === 'no debt' ? 'no loans' : notBy())),
    moneyRow(`Taxes paid, today to ${endAge}`, i => taxes(plans[i].res), true),
  ];
  const ch = plans.map(p => p.chance);
  rows.push({
    label: `Chance the money lasts to ${endAge}`,
    cells: ch.map((c, i) => {
      if (c === null) return { text: 'simulating…', delta: null };
      const text = `${Math.round(c * 100)}%`, b = ch[0];
      if (i === 0 || b === null) return { text, delta: null };
      const pts = Math.round(c * 100) - Math.round(b * 100);
      return { text, delta: pts === 0 ? { text: 'same', better: null } : { text: `${pts > 0 ? '▲' : '▼'} ${Math.abs(pts)} point${Math.abs(pts) === 1 ? '' : 's'}`, better: pts > 0 } };
    }),
  });
  return rows;
}

/**
 * Line patterns of the plans compared, by id: a plan keeps its pattern while others are ticked or
 * unticked, and a new plan takes the lowest free one. Returns the new assignment.
 */
export function assignSlots(prev: ReadonlyMap<string, number>, ids: string[]): Map<string, number> {
  const out = new Map([...prev].filter(([id]) => ids.includes(id)));
  for (const id of ids) {
    if (out.has(id)) continue;
    const used = new Set(out.values());
    let i = 0;
    while (used.has(i)) i++;
    out.set(id, i);
  }
  return out;
}
