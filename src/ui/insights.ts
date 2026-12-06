// Insights: a few plain sentences, each backed by a re-run of the plan with one change. Pure, tested.
import { fiAgeOf, run, type Inputs, type RunResult } from '../engine';
import { atRetire } from './sensitivity';

/** Net worth at an age, in today's money; the last year if the plan ends before. */
const nwAt = (R: RunResult, age: number) => {
  const r = R.years.find(y => y.age === age) ?? R.years[R.years.length - 1];
  return r.netWorth / r.deflator;
};

export type Insight =
  | { kind: 'save'; step: number; age: number; gain: number }
  | { kind: 'retire'; years: number; age: number; endAge: number; diffEnd: number; lasts: boolean; lastsBase: boolean }
  | { kind: 'home'; name: string; fiWith: number | null; fiWithout: number | null }
  | { kind: 'spend'; pct: number; fiBase: number | null; fiLess: number | null }
  | { kind: 'ask'; endAge: number; diffEnd: number; taxLess: number };

/** Tax on share gains (investment account and ASK) over the plan, in today's money. */
const gainsTax = (R: RunResult) => R.years.reduce((t, r) => t + (r.shareTax + r.askTax) / r.priceIndex, 0);

/** `step`: a monthly amount to save on top (spent less, so it ends up invested), DKK of today's money. */
export function insights(I: Inputs, step: number): Insight[] {
  const base = run(I), ageNow = Math.ceil(base.years[0].age), out: Insight[] = [];
  const age = Math.max(I.retireAge, ageNow);
  // saving more each month: spent less, so the surplus is invested (investing more out of the same
  // cash would change little when spare cash is already swept into investments)
  if (I.retireAge > ageNow && I.living > step) out.push({ kind: 'save', step, age, gain: atRetire(run({ ...I, living: I.living - step }), age) - atRetire(base, age) });
  // retiring two years earlier: what is left at the end, and whether the money still lasts (median markets)
  if (I.retireAge - 2 > ageNow) {
    const early = run({ ...I, retireAge: I.retireAge - 2 });
    out.push({ kind: 'retire', years: 2, age: I.retireAge - 2, endAge: I.endAge, diffEnd: nwAt(early, I.endAge) - nwAt(base, I.endAge), lasts: early.ranOutRetired === null, lastsBase: base.ranOutRetired === null });
  }
  // each planned purchase against not buying it: financial independence
  I.homes.forEach((h, i) => {
    if (h.ownedNow) return;
    out.push({ kind: 'home', name: h.name, fiWith: fiAgeOf(base), fiWithout: fiAgeOf(run({ ...I, homes: I.homes.filter((_, j) => j !== i) })) });
  });
  // Denmark: moving the investment account into the ASK as it has room, shown when it adds at least 0,1% at the end
  if (!I.fillAsk && I.taxSystem === 'dk') {
    const on = run({ ...I, fillAsk: true }), diffEnd = nwAt(on, I.endAge) - nwAt(base, I.endAge);
    if (diffEnd > Math.max(5_000, 0.001 * Math.abs(nwAt(base, I.endAge)))) out.push({ kind: 'ask', endAge: I.endAge, diffEnd, taxLess: gainsTax(base) - gainsTax(on) });
  }
  // spending 10% less
  out.push({ kind: 'spend', pct: 0.1, fiBase: fiAgeOf(base), fiLess: fiAgeOf(run({ ...I, living: I.living * 0.9, yearly: I.yearly * 0.9, partnerLiving: I.partnerLiving * 0.9, partnerYearly: I.partnerYearly * 0.9 })) });
  return out;
}

/** One sentence per insight. `money` formats DKK of today's money; `exact` gives a precise amount. */
export function insightText(x: Insight, money: (dkk: number) => string, exact: (dkk: number) => string): string {
  const fi = (a: number | null) => (a === null ? 'not reached' : `age ${a}`);
  switch (x.kind) {
    case 'save': return `Spending ${exact(x.step)} less a month (so it is saved and invested) adds about ${money(x.gain)} by ${x.age}.`;
    case 'retire': return `Retiring at ${x.age} instead of ${x.age + x.years} leaves ${money(Math.abs(x.diffEnd))} ${x.diffEnd <= 0 ? 'less' : 'more'} at ${x.endAge}, and the money ${x.lasts ? 'still lasts' : x.lastsBase ? 'no longer lasts' : 'still runs out'} in median markets.`;
    case 'home': {
      if (x.fiWith === x.fiWithout) return `Buying ${x.name} does not move financial independence (${fi(x.fiWith)}).`;
      if (x.fiWithout !== null && x.fiWith === null) return `Without buying ${x.name} you would reach financial independence at ${x.fiWithout}; with it, not within the plan.`;
      if (x.fiWith !== null && x.fiWithout === null) return `Buying ${x.name} brings financial independence at ${x.fiWith}; without it, not within the plan.`;
      if (x.fiWith === null || x.fiWithout === null) return '';
      const d = x.fiWith - x.fiWithout;
      return `Buying ${x.name} moves financial independence ${Math.abs(d)} year${Math.abs(d) === 1 ? '' : 's'} ${d > 0 ? 'later' : 'earlier'} (${fi(x.fiWith)} instead of ${x.fiWithout}).`;
    }
    case 'ask': return `Moving the investment account into the ASK as it has room (each 1 January) leaves about ${money(x.diffEnd)} more at ${x.endAge}${x.taxLess > 0 ? `, with ${money(x.taxLess)} less tax on gains` : ''}. The shares are sold to do it, so a gain on them is taxed that year.`;
    case 'spend': return x.fiLess === x.fiBase
      ? `Spending ${Math.round(x.pct * 100)}% less on living and yearly costs does not change financial independence (${fi(x.fiBase)}).`
      : `Spending ${Math.round(x.pct * 100)}% less on living and yearly costs brings financial independence to ${fi(x.fiLess)}${x.fiBase === null ? ', where now it is not reached within the plan' : ` instead of ${x.fiBase}`}.`;
  }
}
