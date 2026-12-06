// The result of owning a home sold in the plan: price change less every cost of owning, plus rent.
import { describe, expect, it } from 'vitest';
import { EXAMPLE_DEFAULTS, HOME_DEFAULTS, run, type Inputs } from '../src/engine';
import { homeResult } from '../src/ui/homeResult';
import { dayOf } from '../src/engine';

const plan = (home: Partial<Inputs['homes'][number]>, over: Partial<Inputs> = {}): Inputs => ({
  ...EXAMPLE_DEFAULTS, startDate: '2027-01-01', inflation: 0, thresholdIndex: 0, eqVol: 0, penVol: 0, homeVol: 0, rateVol: 0, rent: 0,
  homes: [{ ...HOME_DEFAULTS, id: 'h1', buyDate: '2028-01-01', sell: true, sellDate: '2033-01-01', ...home }], ...over,
});

describe('home result', () => {
  it('no loan, no costs: the result is the price change, 5 years at 10% (the price, in today\'s money, grows to the purchase too)', () => {
    const r = homeResult(run(plan({ price: 1_000_000, downPct: 1, mortgagePct: 0, appreciation: 0.1, otherClosing: 0, sellCostPct: 0, ownerCosts: 0, utilities: 0, maintenance: 0, grundPromille: 0 })), 0)!;
    expect(r.bought).toBeCloseTo(1_100_000, 0);
    expect(r.sold).toBeCloseTo(1_100_000 * 1.1 ** 5, 0);
    expect(r.months).toBeCloseTo(60, 6);
    expect(r.result).toBeCloseTo(r.sold - r.bought - r.buyCosts - r.taxes, 6);
    expect(r.sellCosts).toBe(0);
  });
  it('equals the cash put in and taken out: sale proceeds less purchase cash and every payment except repayments', () => {
    const res = run(plan({ price: 3_000_000, rateType: 'fixed', refi: true, refiDate: '2030-06-01' }));
    const r = homeResult(res, 0)!, Y = res.years.filter(y => y.year >= r.from && y.year <= r.to);
    const paid = Y.reduce((a, y) => { const h = y.homes[0]; return a + h.interest + h.bidrag + h.evs + h.grund + h.running + h.refi; }, 0);
    const cashIn = Y.reduce((a, y) => a + y.homes[0].saleNet, 0), cashOut = Y.reduce((a, y) => a + y.homes[0].purchaseCash, 0);
    const repaid = Y.reduce((a, y) => a + y.homes[0].principal, 0);
    const relief = Y.reduce((a, y) => a + y.homes[0].interestRelief, 0);
    // the sale repays what is left of the loans: everything repaid along the way comes back, and so does the tax the interest saved
    expect(relief).toBeGreaterThan(0.25 * r.interest);
    expect(r.relief).toBeCloseTo(relief, 6);
    expect(r.result).toBeCloseTo(cashIn - cashOut - paid - repaid + relief, 0);
    expect(r.refi).toBeGreaterThan(0);
    expect(r.sellCosts).toBeCloseTo(r.sold * 0.02, 6);
  });
  it('renting instead counts the plan rent over the months owned', () => {
    const r = homeResult(run(plan({ price: 2_000_000 }, { rent: 10_000 })), 0)!;
    expect(r.rentInstead).toBeCloseTo(10_000 * 60, 0);
  });
  it('the profit or loss is what came back less what went in; nominal, the parts add up to it exactly', () => {
    const r = homeResult(run(plan({ price: 3_000_000 })), 0)!;
    expect(r.result).toBeCloseTo(r.gotBack - r.putIn, 6);
    expect(Math.abs(r.loanInflation)).toBeLessThan(1);
  });
  it("in today's money, repaying the loan in cheaper money is a gain of its own", () => {
    const res = run(plan({ price: 3_000_000 }, { inflation: 0.03 }));
    const pi = (y: number) => res.years.find(r => r.year === y)!.priceIndex;
    const r = homeResult(res, 0, (row, x) => x / row.priceIndex, (row, x) => x / pi(row.year))!;
    expect(r.result).toBeCloseTo(r.gotBack - r.putIn, 6);
    expect(r.loanInflation).toBeGreaterThan(0);
  });
  it('renting and investing instead: with no return it is the plain comparison with renting', () => {
    const r = homeResult(run(plan({ price: 2_000_000 }, { rent: 10_000, eqReturn: 0 })), 0)!;
    expect(r.vsRenting).toBeCloseTo(r.result + r.rentInstead, 0);
  });
  it('renting and investing instead: the cash at purchase grows at the stock return after 27% tax', () => {
    // no loan and no costs but the purchase's: the renter invests the purchase cash for the 5 years owned
    const eq = 0.1 / (1 - 0.27);
    const res = run(plan({ price: 1_000_000, downPct: 1, mortgagePct: 0, appreciation: 0, otherClosing: 0, sellCostPct: 0, ownerCosts: 0, utilities: 0, maintenance: 0, grundPromille: 0 }, { eqReturn: eq }));
    const r = homeResult(res, 0)!, paidTax = res.years.reduce((a, y) => a + y.homes[0].evs, 0);
    const cash = res.years.find(y => y.homes[0].bought)!.homes[0].purchaseCash, years = (dayOf('2033-01-01') - dayOf('2028-01-01')) / 365.25;
    expect(r.investReturn).toBeCloseTo(0.1, 9);
    // the property value tax paid along the way is invested too: between no growth and five years of it
    expect(r.renterHas).toBeGreaterThan(cash * 1.1 ** years + paidTax);
    expect(r.renterHas).toBeLessThan(cash * 1.1 ** years + paidTax * 1.1 ** years);
    expect(r.vsRenting).toBeCloseTo(r.sold - r.renterHas, 0);
  });
  it('none when the home is not sold', () => {
    expect(homeResult(run(plan({ sell: false })), 0)).toBeNull();
  });
});
