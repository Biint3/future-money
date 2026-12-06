// What moves the needle: net worth at retirement when one input is nudged down or up, everything else
// unchanged (deterministic runs, median markets). Pure, unit-tested; the chart is charts/tornado.ts.
import { run, type Home, type Inputs, type RunResult } from '../engine';

export interface Nudge { label: string; low: string; high: string; down: number; up: number }

type Spec = { label: string; low: string; high: string; set: (I: Inputs, s: -1 | 1) => Inputs; when?: (I: Inputs) => boolean };
const homes = (I: Inputs, f: (h: Home) => Partial<Home>): Inputs => ({ ...I, homes: I.homes.map(h => ({ ...h, ...f(h) })) });

export const SPECS: Spec[] = [
  { label: 'Stock return', low: '−1 point', high: '+1 point', set: (I, s) => ({ ...I, eqReturn: I.eqReturn + s * 0.01 }) },
  { label: 'Pension return', low: '−1 point', high: '+1 point', set: (I, s) => ({ ...I, penReturn: I.penReturn + s * 0.01 }) },
  { label: 'Salary growth', low: '−1 point', high: '+1 point', set: (I, s) => ({ ...I, salaryGrowth: I.salaryGrowth + s * 0.01, career: I.career.map(c => (c.kind === 'job' ? { ...c, growth: c.growth + s * 0.01 } : c)) }) },
  { label: 'Living costs', low: '−10%', high: '+10%', set: (I, s) => ({ ...I, living: I.living * (1 + s * 0.1), partnerLiving: I.partnerLiving * (1 + s * 0.1) }) },
  { label: 'Inflation', low: '−1 point', high: '+1 point', set: (I, s) => ({ ...I, inflation: I.inflation + s * 0.01 }) },
  { label: 'Home price growth', low: '−1 point', high: '+1 point', set: (I, s) => homes(I, h => ({ appreciation: h.appreciation + s * 0.01 })), when: I => I.homes.length > 0 },
  { label: 'Mortgage rates', low: '−1 point', high: '+1 point', set: (I, s) => homes(I, h => ({ mortgageRate: h.mortgageRate + s * 0.01, rateLater: h.rateLater + s * 0.01, refiRate: h.refiRate + s * 0.01, bankRate: h.bankRate + s * 0.01 })), when: I => I.homes.some(h => h.mortgagePct > 0 || h.mortgageDebt > 0) },
];

/** Net worth at the age of retirement, in today's money (the row's deflator). */
export function atRetire(R: RunResult, age: number): number {
  const r = R.years.find(y => y.age === age) ?? R.years[R.years.length - 1];
  return r.netWorth / r.deflator;
}

/** Each nudge's change in net worth at retirement against the plan, today's money; largest swing first. */
export function sensitivity(I: Inputs): { base: number; age: number; nudges: Nudge[] } {
  const age = Math.max(I.retireAge, Math.ceil(run(I).years[0].age));
  const base = atRetire(run(I), age);
  const nudges = SPECS.filter(s => !s.when || s.when(I)).map(s => ({
    label: s.label, low: s.low, high: s.high,
    down: atRetire(run(s.set(I, -1)), age) - base, up: atRetire(run(s.set(I, 1)), age) - base,
  }));
  nudges.sort((a, b) => Math.max(Math.abs(b.down), Math.abs(b.up)) - Math.max(Math.abs(a.down), Math.abs(a.up)));
  return { base, age, nudges };
}
