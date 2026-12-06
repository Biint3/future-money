// Compare plans (scenarios, a saved plan re-run from today, the plan without an event): key figures side by side. Pure, unit-tested.
import { milestones, run, type Inputs, type RunResult } from '../engine';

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
