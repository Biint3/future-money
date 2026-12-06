import type { RunResult, YearRow } from './types';

export interface Milestones {
  millionEur: number | null; fiAge: number | null; debtFree: number | null;
  peakAge: number; peak: number; atRetire: number; ranOut: number | null;
}

/**
 * Financial independence: the first age at which liquid investments × safe withdrawal rate cover
 * retirement-level spending plus housing running costs net of rent received. Null if never reached.
 */
export function fiAgeOf(res: RunResult): number | null {
  const I = res.inputs;
  // a short first year's flows are scaled up to a whole year; a partner's costs once you live together
  const own = I.living * 12 + I.yearly, theirs = (I.partnerLiving ?? 0) * 12 + (I.partnerYearly ?? 0);
  const fi = res.years.find(r => (r.ask + r.depot) * I.swr
    >= (own + (r.partnerLiving > 0 ? theirs : 0)) * r.priceIndex * I.retireSpend + (r.housing - r.principalPaid - r.rentalIncome) * 12 / Math.max(r.months, 1e-9));
  return fi ? fi.age : null;
}

/** The net worth goal in DKK: the input, or 1 M€ when it is 0. */
export const goalDkk = (I: { goal?: number; eurDkk: number }): number => ((I.goal ?? 0) > 0 ? I.goal! : 1e6 * I.eurDkk);

export function milestones(res: RunResult, real: boolean): Milestones {
  const Y = res.years, I = res.inputs;
  const v = (r: YearRow, k: keyof YearRow) => (real ? (r[k] as number) / r.deflator : (r[k] as number));
  const million = goalDkk(I);
  const m = Y.find(r => v(r, 'netWorth') >= million);
  const fi = fiAgeOf(res);
  const paid = Y.find((r, i) => i > 0 && Y[i - 1].debt > 0 && r.debt <= 1);
  const peak = Y.reduce((a, r) => (v(r, 'netWorth') > v(a, 'netWorth') ? r : a), Y[0]);
  const atRet = Y.find(r => r.age === I.retireAge) ?? Y[Y.length - 1];
  return {
    millionEur: m ? m.age : null, fiAge: fi, debtFree: paid ? paid.age : null,
    peakAge: peak.age, peak: v(peak, 'netWorth'), atRetire: v(atRet, 'netWorth'), ranOut: res.ranOut,
  };
}
