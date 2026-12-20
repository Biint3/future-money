import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type YearRow } from '../src/engine';
import { IN, yearFlows } from '../src/ui/flows';

const row = (o: Partial<YearRow>): YearRow => ({
  year: 2030, age: 40, working: true, country: 'dk', months: 12, priceIndex: 1, deflator: 1,
  gross: 0, salary: 0, pensionContrib: 0, penPay: 0, penPayFree: 0, childCost: 0, childBenefit: 0, partnerSalary: 0, partnerTax: 0, partnerLiving: 0, exitTax: 0, exitDeferred: 0, pension53: 0, pension53Return: 0, spendLevel: 1, statePen: 0, incomeTax: 0, am: 0, shareTax: 0, askTax: 0, palTax: 0, propTax: 0, wealthTax: 0, dkSourceTax: 0, statePenEs: 0, pensionAbroad: 0,
  housing: 0, interestPaid: 0, interestRelief: 0, principalPaid: 0, rentPaid: 0, rentalIncome: 0, living: 0, invested: 0, withdrawn: 0, purchaseCash: 0, saleNet: 0,
  cash: 0, ask: 0, depot: 0, pension: 0, home: 0, mortgage: 0, bankLoan: 0, debt: 0, equity: 0, things: 0, netWorth: 0, liquid: 0, homes: [], ...o,
});
const total = (L: [string, string, number][], f: (l: [string, string, number]) => boolean) => L.filter(f).reduce((s, l) => s + l[2], 0);

describe('yearly flows', () => {
  it('splits salary, pension and housing by hand', () => {
    // salary 600k, own 4% = 24k, employer 8% = 48k; tax 200k, rent 120k, living 150k, invested 50k
    // cash in 576k, out 520k → cash should rise 56k; it rose 58k, so 2k is interest
    const L = yearFlows(row({ salary: 600_000, gross: 648_000, pensionContrib: 72_000, incomeTax: 200_000, housing: 120_000, rentPaid: 120_000, living: 150_000, invested: 50_000, cash: 158_000 }), 100_000);
    const get = (a: string, b: string) => L.find(l => l[0] === a && l[1] === b)?.[2];
    expect(get('Salary after own pension', IN)).toBe(576_000);
    expect(get('Own pension contribution', 'Pension savings')).toBe(24_000);
    expect(get('Employer pension', 'Pension savings')).toBe(48_000);
    expect(get('Cash interest', IN)).toBe(2_000);
    expect(get(IN, 'Added to cash')).toBe(58_000);
    expect(get(IN, 'Rent')).toBe(120_000); // housing that is only rent skips the Housing node
    expect(get(IN, 'Housing')).toBeUndefined();
    expect(total(L, l => l[1] === IN)).toBe(total(L, l => l[0] === IN));
  });
  it('pays the wealth tax out of cash', () => {
    // living 100k and wealth tax 30k from cash 200k: 130k taken from cash, no other costs
    const L = yearFlows(row({ living: 100_000, wealthTax: 30_000, cash: 70_000 }), 200_000);
    expect(L.find(l => l[0] === IN && l[1] === 'Wealth tax')?.[2]).toBe(30_000);
    expect(L.find(l => l[0] === 'Taken from cash')?.[2]).toBe(130_000);
    expect(L.some(l => l[1] === 'Other costs')).toBe(false);
  });
  it('draws from cash when spending exceeds income', () => {
    const L = yearFlows(row({ living: 100_000, cash: 20_000 }), 100_000);
    expect(L.find(l => l[0] === 'Taken from cash')?.[2]).toBe(80_000);
    expect(total(L, l => l[1] === IN)).toBe(total(L, l => l[0] === IN));
  });
  it('balances every year of the example plan, and interest is never negative', () => {
    const res = run(DEFAULTS);
    let prev = DEFAULTS.cash;
    for (const r of res.years) {
      const L = yearFlows(r, prev);
      const inn = total(L, l => l[1] === IN), out = total(L, l => l[0] === IN);
      expect(Math.abs(inn - out)).toBeLessThan(2);
      expect(L.some(l => l[0] === IN && l[1] === 'Other costs' && l[2] > 1)).toBe(false);
      prev = r.cash;
    }
  });
});
