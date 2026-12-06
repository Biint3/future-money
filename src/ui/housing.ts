// Housing breakdown for one home: loan-to-value over time, what owning it costs, and the plan without
// it (renting instead). Pure, unit-tested; the chart is charts/housing.ts.
import { run, type Inputs, type RunResult } from '../engine';

export interface HomeStory {
  /** first year owned (age, LTV at that year's end), or null if never owned in the plan */
  first: { age: number; year: number; ltv: number } | null;
  /** age when the loans fall to 60% of the value, and when they are repaid; null = not in the plan */
  ltv60: number | null; paidOff: number | null;
  /** totals over the years owned, DKK nominal */
  interest: number; bidrag: number; principal: number; taxes: number; running: number;
}

export function homeStory(res: RunResult, i: number): HomeStory {
  const s: HomeStory = { first: null, ltv60: null, paidOff: null, interest: 0, bidrag: 0, principal: 0, taxes: 0, running: 0 };
  let hadDebt = false;
  for (const r of res.years) {
    const h = r.homes[i];
    if (!h || !h.owned) continue;
    const debt = h.mortgage + h.bankLoan, ltv = h.value > 0 ? debt / h.value : 0;
    if (!s.first) s.first = { age: r.age, year: r.year, ltv };
    if (debt > 1) hadDebt = true;
    if (s.ltv60 === null && hadDebt && ltv <= 0.6 && s.first.ltv > 0.6) s.ltv60 = r.age;
    if (s.paidOff === null && hadDebt && debt <= 1 && !h.sold) s.paidOff = r.age;
    s.interest += h.interest; s.bidrag += h.bidrag; s.principal += h.principal; s.taxes += h.evs + h.grund; s.running += h.running;
  }
  return s;
}

export interface WithoutHome { atRetire: number; atEnd: number; diffRetire: number; diffEnd: number; retireAge: number }

/**
 * The same plan without home i (paying the plan's rent instead while you have no home of your own),
 * against the plan with it: net worth at retirement and at the end, DKK nominal. diff > 0: the home adds.
 */
export function withoutHome(I: Inputs, res: RunResult, i: number): WithoutHome {
  const alt = run({ ...I, homes: I.homes.filter((_, j) => j !== i) });
  const at = (R: RunResult, age: number) => (R.years.find(r => r.age === age) ?? R.years[R.years.length - 1]).netWorth;
  const end = (R: RunResult) => R.years[R.years.length - 1].netWorth;
  return {
    retireAge: I.retireAge,
    atRetire: at(alt, I.retireAge), atEnd: end(alt),
    diffRetire: at(res, I.retireAge) - at(alt, I.retireAge), diffEnd: end(res) - end(alt),
  };
}
