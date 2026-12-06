// Stopping work early and living from savings, investment withdrawals and later pensions. Pure, unit-tested.
import { ageOn, dayOf, run, type Inputs, type McSummary, type RunResult } from '../engine';

/** The plan carries you when the money lasts from retirement to the end and there is no cash gap before it. */
export const carries = (r: RunResult): boolean => r.ranOutRetired === null && r.gap === null;

/**
 * The earliest whole age (after today's) at which you could stop working and still have the money last to
 * the end of the plan in median markets; null when even the plan's own retirement age does not carry you.
 * Ages up to the plan's end age are tried; a binary search, so a handful of runs.
 */
export function earliestStop(I: Inputs): number | null {
  const now = ageOn(dayOf(I.birthDate), dayOf(I.startDate));
  const ok = (age: number) => carries(run({ ...I, retireAge: age }));
  let lo = now + 1, hi = Math.max(lo, Math.min(I.retireAge, I.endAge));
  if (!ok(hi)) {
    // later than planned: search up to the end age
    let a = hi + 1;
    while (a <= I.endAge && !ok(a)) a++;
    return a <= I.endAge ? a : null;
  }
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ok(mid)) hi = mid; else lo = mid + 1;
  }
  return lo;
}

/** Living after you stop working: the first full year retired, in DKK nominal. */
export interface Retirement {
  age: number; year: number;
  /** Cash and investments at the end of the year before you stop. */
  liquidStart: number;
  withdrawn: number; spending: number; pension: number; statePension: number;
  /** Withdrawals as a share of the investments at the start of the year. */
  rate: number;
  /** Age at which the money runs out, or null if it lasts. */
  runsOut: number | null;
}

export function retirementView(res: RunResult): Retirement | null {
  const I = res.inputs, Y = res.years;
  const k = Y.findIndex(r => r.age === I.retireAge + 1 && r.months >= 12 - 1e-9);
  if (k < 1) return null;
  const r = Y[k], prev = Y[k - 1], inv = prev.ask + prev.depot;
  const before = Y.find(y => y.age === I.retireAge - 1) ?? prev;
  return {
    age: r.age, year: r.year, liquidStart: before.cash + before.ask + before.depot,
    withdrawn: r.withdrawn - r.invested, spending: r.living + r.housing, pension: r.penPay, statePension: r.statePen,
    rate: inv > 0 ? Math.max(0, r.withdrawn - r.invested) / inv : 0,
    runsOut: res.ranOutRetired,
  };
}

/** "62%" (whole percent). */
const pc = (x: number) => `${Math.round(x * 100)}%`;

/**
 * Under the range of outcomes: how often the guardrails cut retirement spending and how deep, or, with
 * the fixed rule and a shaky plan, a pointer to them. Null when there is nothing to say.
 */
export function guardrailLine(I: Inputs, s: McSummary): string | null {
  if (!Number.isFinite(s.pLasts)) return null;
  if (I.spendRule === 'guardrails') {
    if (!(s.pCut > 0)) return 'Guardrails: spending never needs cutting in these markets.';
    return `Guardrails: retirement spending is cut at some point in ${pc(s.pCut)} of markets; in the worst tenth it falls to ${pc(s.lowSpendP10)} of the plan at its lowest (floor ${pc(I.spendFloor)}).`;
  }
  return s.pLasts < 0.9 ? 'Spending less while markets are down (guardrails, under Spending) often raises the chance your money lasts.' : null;
}
