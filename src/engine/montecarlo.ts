// Monte Carlo: many seeded runs of the monthly simulation, summarised as percentile bands.
// Only stock (ASK, investment account) and pension returns are random; salary, inflation, home prices
// and interest rates follow the inputs.
import type { Inputs } from './types';
import { run } from './simulate';
import { fiAgeOf, goalDkk } from './milestones';

export const MC_RUNS = 1000;
export const MC_PERCENTILES = [0.1, 0.25, 0.5, 0.75, 0.9] as const;

/** Net worth percentiles per age (DKK). Index i of each array is age ages[i]. */
export interface Bands { p10: number[]; p25: number[]; p50: number[]; p75: number[]; p90: number[] }

export interface McSummary {
  runs: number;
  ages: number[];
  /** Calendar year of each entry. */
  years: number[];
  /** Deflator per age (same in every run), to show bands in today's money or nominal. */
  deflator: number[];
  nominal: Bands;
  real: Bands;
  /** Share of runs in which cash and investments last to the end age. */
  /** Share of runs where the money lasts from retirement to the end of the plan. */
  pLasts: number;
  /** Share of runs with a cash gap before retirement (overdraft with nothing left to sell). */
  pGap: number;
  /** Share of runs that reach financial independence by the end age. */
  pFi: number;
  /** Financial-independence age at the 10th / 50th / 90th percentile; null = not reached by then. */
  fiP10: number | null; fiP50: number | null; fiP90: number | null;
  /** Per home: its value's 10th / 50th / 90th percentile each year, nominal DKK; null in years it is not owned. */
  homes: { p10: (number | null)[]; p50: (number | null)[]; p90: (number | null)[] }[];
  /**
   * Guardrails: share of runs in which retirement spending is ever cut, and the lowest spending level
   * (share of the plan) reached in the worst tenth of runs. 0 and 1 with the 'fixed' rule.
   */
  pCut: number; lowSpendP10: number;
  /** Age net worth first reaches the goal (1 M€ unless set) at the 10th / 50th / 90th percentile (nominal and in today's money); null = not by the end. */
  million: { nominal: (number | null)[]; real: (number | null)[] };
  /** Share of runs that reach the goal by the goal's age (by the end of the plan without one), nominal and in today's money. */
  pGoal: { nominal: number; real: number };
}

/**
 * Percentile of sorted values with linear interpolation between closest ranks
 * (Excel PERCENTILE.INC / numpy default): position (n − 1)·p.
 */
export function percentile(sorted: ArrayLike<number>, p: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  const pos = (n - 1) * p, lo = Math.floor(pos), hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (pos - lo) * (sorted[hi] - sorted[lo]);
}

/** Nearest-rank percentile (the smallest value with at least p of the data at or below it). For whole ages. */
export function nearestRank(sorted: ArrayLike<number>, p: number): number {
  const n = sorted.length;
  return sorted[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))];
}

/** Collects runs one at a time so callers can split the work into chunks. */
export class McAccumulator {
  readonly nYears: number;
  private nw: Float64Array;   // run-major: nw[run * nYears + year], nominal DKK
  private fi: number[] = [];
  private lasts = 0;
  private gaps = 0;
  private ages: number[] = [];
  private years: number[] = [];
  private deflator: number[] = [];
  private hv: Float64Array[];   // per home, run-major like nw; NaN when not owned
  private low: number[] = [];  // lowest spending level of each run
  private mNom: number[] = []; private mReal: number[] = []; // age reaching 1 M€ per run (Infinity: never)
  count = 0;

  constructor(private inputs: Inputs, readonly runs: number = MC_RUNS) {
    this.nYears = run(inputs).years.length;
    this.nw = new Float64Array(runs * this.nYears);
    this.hv = inputs.homes.map(() => new Float64Array(runs * this.nYears));
  }

  /** Adds one run with the given seed. */
  add(seed: number): void {
    if (this.count >= this.runs) return;
    const res = run(this.inputs, { seed });
    const Y = res.years, off = this.count * this.nYears;
    if (this.count === 0) { this.ages = Y.map(r => r.age); this.years = Y.map(r => r.year); this.deflator = Y.map(r => r.deflator); }
    for (let i = 0; i < this.nYears; i++) {
      this.nw[off + i] = Y[i].netWorth;
      for (let h = 0; h < this.hv.length; h++) { const hy = Y[i].homes[h]; this.hv[h][off + i] = hy?.owned ? hy.value : NaN; }
    }
    this.fi.push(fiAgeOf(res) ?? Infinity);
    this.low.push(Y.reduce((m, r) => Math.min(m, r.spendLevel), 1));
    const million = goalDkk(this.inputs);
    this.mNom.push(Y.find(r => r.netWorth >= million)?.age ?? Infinity);
    this.mReal.push(Y.find(r => r.netWorth / r.deflator >= million)?.age ?? Infinity);
    if (res.ranOutRetired === null) this.lasts++;
    if (res.gap) this.gaps++;
    this.count++;
  }

  summary(): McSummary {
    const n = this.count, col = new Float64Array(n);
    const nominal: Bands = { p10: [], p25: [], p50: [], p75: [], p90: [] };
    const real: Bands = { p10: [], p25: [], p50: [], p75: [], p90: [] };
    const keys = ['p10', 'p25', 'p50', 'p75', 'p90'] as const;
    for (let i = 0; i < this.nYears; i++) {
      for (let k = 0; k < n; k++) col[k] = this.nw[k * this.nYears + i];
      col.sort();
      MC_PERCENTILES.forEach((p, j) => {
        const x = percentile(col, p);
        nominal[keys[j]].push(x);
        real[keys[j]].push(x / this.deflator[i]);
      });
    }
    const homes = this.hv.map(hv => {
      const b = { p10: [] as (number | null)[], p50: [] as (number | null)[], p90: [] as (number | null)[] };
      for (let i = 0; i < this.nYears; i++) {
        for (let k = 0; k < n; k++) col[k] = hv[k * this.nYears + i];
        const owned = n > 0 && Number.isFinite(col[0]);
        if (owned) col.sort();
        b.p10.push(owned ? percentile(col, 0.1) : null); b.p50.push(owned ? percentile(col, 0.5) : null); b.p90.push(owned ? percentile(col, 0.9) : null);
      }
      return b;
    });
    const fi = [...this.fi].sort((a, b) => a - b);
    const age = (p: number) => { const a = nearestRank(fi, p); return Number.isFinite(a) ? a : null; };
    return {
      runs: n, ages: this.ages, years: this.years, deflator: this.deflator, nominal, real,
      pLasts: n ? this.lasts / n : NaN,
      pGap: n ? this.gaps / n : NaN,
      pFi: n ? fi.filter(Number.isFinite).length / n : NaN,
      fiP10: age(0.1), fiP50: age(0.5), fiP90: age(0.9),
      homes,
      pCut: n ? this.low.filter(x => x < 1 - 1e-9).length / n : NaN,
      lowSpendP10: n ? nearestRank([...this.low].sort((a, b) => a - b), 0.1) : NaN,
      million: { nominal: ranks(this.mNom), real: ranks(this.mReal) },
      pGoal: { nominal: share(this.mNom, this.inputs.goalAge || Infinity), real: share(this.mReal, this.inputs.goalAge || Infinity) },
    };
  }
}

/** 10th, 50th and 90th percentile of ages (Infinity = never), null where not reached. */
/** Share of runs whose age is at most `by` (Infinity: never reached). */
const share = (a: number[], by: number): number => (a.length ? a.filter(x => x <= by).length / a.length : NaN);

function ranks(a: number[]): (number | null)[] {
  if (!a.length) return [null, null, null];
  const s = [...a].sort((x, y) => x - y);
  return [0.1, 0.5, 0.9].map(p => { const x = nearestRank(s, p); return Number.isFinite(x) ? x : null; });
}

/** Runs seeds firstSeed … firstSeed + runs − 1 and summarises them. */
export function monteCarlo(inputs: Inputs, runs = MC_RUNS, firstSeed = 1): McSummary {
  const acc = new McAccumulator(inputs, runs);
  for (let i = 0; i < runs; i++) acc.add(firstSeed + i);
  return acc.summary();
}
