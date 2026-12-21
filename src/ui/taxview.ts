// The tax view: today's average and marginal rate on salary, and how far salary sits from the Danish
// brackets. Pure, unit-tested; the chart is charts/taxes.ts.
import { DK_2026, dkRates, getTaxSystem, type Inputs } from '../engine';

export interface Bracket { name: string; threshold: number; gapSalary: number }
export interface TaxToday {
  salary: number; tax: number;
  /** tax ÷ salary, and the share of the next 10.000 of salary that goes in tax (own pension saved apart) */
  avg: number; marginal: number;
  /** Denmark only: brackets above today's salary, with the extra salary that reaches each */
  next: Bracket[];
}

const STEP = 10_000;

export function taxToday(I: Inputs): TaxToday {
  const T = getTaxSystem(I, I.taxSystem), year = +I.startDate.slice(0, 4);
  const f = Math.pow(1 + I.thresholdIndex, Math.max(0, year - DK_2026.baseYear));
  const tax = (s: number) => T.incomeTax({
    salary: s * (1 - I.pensionOwn), pensionContrib: s * (I.pensionOwn + I.pensionEmployer), pensionOwn: s * I.pensionOwn,
    pensionPay: 0, statePension: 0, nki: 0, year, kommune: I.kommune, kirke: I.kirke, f,
  });
  const now = tax(I.salary), more = tax(I.salary + STEP);
  const next: Bracket[] = [];
  if (I.taxSystem === 'dk') {
    // personal income after AM-bidrag grows by (1 − own pension) × (1 − AM) per krone of salary
    const per = (1 - I.pensionOwn) * (1 - DK_2026.am);
    const { R, f: fy } = dkRates(year, f);
    for (const [name, gr] of [['mellemskat', R.mellemGr], ['topskat', R.topGr], ['top-topskat', R.toptopGr]] as const) {
      const threshold = gr * fy;
      if (now.pi < threshold) next.push({ name, threshold, gapSalary: (threshold - now.pi) / per });
    }
  }
  return { salary: I.salary, tax: now.total, avg: I.salary > 0 ? now.total / I.salary : 0, marginal: (more.total - now.total) / STEP, next };
}
