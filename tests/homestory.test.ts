import { describe, expect, it } from 'vitest';
import { DEFAULTS, HOME_DEFAULTS, run, type HomeYear, type RunResult, type YearRow } from '../src/engine';
import { homeStory, withoutHome } from '../src/ui/housing';

const hy = (o: Partial<HomeYear>): HomeYear => ({ owned: true, value: 0, mortgage: 0, bankLoan: 0, months: 12, interest: 0, bidrag: 0, principal: 0, evs: 0, grund: 0, running: 0, rentIncome: 0, purchaseCash: 0, purchasePrice: 0, saleNet: 0, salePrice: 0, saleCost: 0, taxableGain: 0, refi: 0, saleTax: 0, interestRelief: 0, imputedTax: 0, liquidBefore: 0, bought: false, sold: false, ...o });
const res = (homes: HomeYear[]): RunResult => ({ years: homes.map((h, k) => ({ year: 2030 + k, age: 40 + k, homes: [h] } as unknown as YearRow)) } as RunResult);

describe('home story', () => {
  it('reads LTV at purchase, the 60% point and payoff, by hand', () => {
    const s = homeStory(res([
      hy({ owned: false }),
      hy({ value: 1_000_000, mortgage: 800_000, interest: 30_000, bidrag: 6_000, principal: 20_000, evs: 5_000, grund: 4_000, running: 10_000 }), // 80%
      hy({ value: 1_100_000, mortgage: 700_000 }),  // 63,6%
      hy({ value: 1_200_000, mortgage: 700_000 }),  // 58,3% → 60% reached at 43
      hy({ value: 1_300_000, mortgage: 0 }),        // repaid at 44
    ]), 0);
    expect(s.first).toEqual({ age: 41, year: 2031, ltv: 0.8 });
    expect(s.ltv60).toBe(43); expect(s.paidOff).toBe(44);
    expect([s.interest, s.bidrag, s.principal, s.taxes, s.running]).toEqual([30_000, 6_000, 20_000, 9_000, 10_000]);
  });
  it('a home bought with cash has no LTV milestones', () => {
    const s = homeStory(res([hy({ value: 500_000 })]), 0);
    expect(s.first?.ltv).toBe(0); expect(s.ltv60).toBeNull(); expect(s.paidOff).toBeNull();
  });
  it('the plan without a home is the same plan run without it', () => {
    const I = { ...DEFAULTS, homes: [{ ...HOME_DEFAULTS }] };
    const R = run(I), w = withoutHome(I, R, 0), alt = run({ ...I, homes: [] });
    expect(w.atEnd).toBe(alt.years.at(-1)!.netWorth);
    expect(w.diffEnd).toBeCloseTo(R.years.at(-1)!.netWorth - alt.years.at(-1)!.netWorth, 6);
  });
});
