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

/** The same inputs with the other retirement spending rule. */
export const otherRule = (I: Inputs): Inputs => ({ ...I, spendRule: I.spendRule === 'guardrails' ? 'fixed' : 'guardrails' });

/** "62%" (whole percent). */
const pc = (x: number) => `${Math.round(x * 100)}%`;

/**
 * Under the range of outcomes: what the guardrails gain (the chance the money lasts with and without
 * them, once the other rule's runs are in) and what they cost (how often and how deep spending is cut).
 * With the fixed rule: what guardrails would gain, if anything. Null when there is nothing to say.
 */
export function guardrailLine(I: Inputs, s: McSummary, otherLasts: number | null = null): string | null {
  if (!Number.isFinite(s.pLasts)) return null;
  const known = otherLasts !== null && Number.isFinite(otherLasts);
  if (I.spendRule === 'guardrails') {
    if (I.spendFloor >= 1 - 1e-9) return 'Floor 100%: the guardrails cannot cut anything. Lower it to see what they do.';
    const gain = `With guardrails your money lasts to ${I.endAge} in ${pc(s.pLasts)} of markets${known ? ` (${pc(otherLasts!)} if you keep spending as planned)` : ''}.`;
    if (!(s.pCut > 0)) return `${gain} Your investments never fall far enough below the expected path to cut spending.`;
    const low = s.lowSpendP10 <= I.spendFloor + 1e-9 ? `the floor, ${pc(I.spendFloor)} of the plan` : `${pc(s.lowSpendP10)} of the plan`;
    return `${gain} The cost: in ${pc(s.pCut)} of markets you spend less for at least a year; in the worst tenth, living and yearly costs drop to ${low}.`;
  }
  if (known && Math.round(otherLasts! * 100) > Math.round(s.pLasts * 100)) return `Spending less in bad years (guardrails, under Spending) would raise this from ${pc(s.pLasts)} to ${pc(otherLasts!)}.`;
  if (!known && s.pLasts < 0.9) return 'Spending less in bad years (guardrails, under Spending) can raise the chance your money lasts.';
  return null;
}
