import type { RunResult, YearRow } from './types';

export interface Milestones {
  millionEur: number | null; fiAge: number | null; debtFree: number | null;
  peakAge: number; peak: number; atRetire: number; ranOut: number | null;
}

export function milestones(res: RunResult, real: boolean): Milestones {
  const Y = res.years, I = res.inputs;
  const v = (r: YearRow, k: keyof YearRow) => (real ? (r[k] as number) / r.deflator : (r[k] as number));
  const million = 1e6 * I.eurDkk;
  const m = Y.find(r => v(r, 'netWorth') >= million);
  // Financial independence: liquid investments × safe withdrawal rate cover retirement-level spending + housing running costs
  const fi = Y.find(r => (r.ask + r.depot) * I.swr >= (r.living / (r.working ? 1 : I.retireSpend)) * I.retireSpend + (r.housing - r.principalPaid));
  const paid = Y.find((r, i) => i > 0 && Y[i - 1].debt > 0 && r.debt <= 1);
  const peak = Y.reduce((a, r) => (v(r, 'netWorth') > v(a, 'netWorth') ? r : a), Y[0]);
  const atRet = Y.find(r => r.age === I.retireAge) ?? Y[Y.length - 1];
  return {
    millionEur: m ? m.age : null, fiAge: fi ? fi.age : null, debtFree: paid ? paid.age : null,
    peakAge: peak.age, peak: v(peak, 'netWorth'), atRetire: v(atRet, 'netWorth'), ranOut: res.ranOut,
  };
}
