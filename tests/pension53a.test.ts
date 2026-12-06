// A pension under pensionsbeskatningsloven § 53 A without deduction (docs/RATES.md): contributions are taxed as
// salary, the yearly return is Danish capital income while you live in Denmark (no PAL-skat, losses carried
// forward), payouts are tax-free. Expected values are computed by hand from those rules (2026 amounts, f = 1).
import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, getTaxSystem, run, type Inputs } from '../src/engine';
import { DK_2026 as R } from '../src/engine/tax/dk/rates-2026';

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], startDate: '2027-01-01', birthDate: '1987-01-01', retireAge: 65, endAge: 90,
  payoutAge: 67, payoutYears: 10, statePension: 0, salary: 500_000, salaryGrowth: 0, pensionOwn: 0.04, pensionEmployer: 0.08,
  inflation: 0, thresholdIndex: 0, cashRate: 0, cash: 0, ask: 0, depot: 0, pension: 0, alderNow: 0, alderYearly: 0,
  pensionPayout: 'rate', taxSystem: 'dk', kommune: 0.25, kirke: 0, penReturn: 0, penVol: 0, eqVol: 0,
  pensionScheme: 'ordinary', ordinaryNow: 0, invest: 0, sweep: false, ...over,
});
const year = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;

describe('§ 53 A pension', () => {
  it('contributions are taxed as salary: no deduction, AM-bidrag as before, the same balance', () => {
    const a = year(base(), 2027), b = year(base({ pensionScheme: '53a' }), 2027);
    // 12 % of 500.000 = 60.000; after 8 % AM-bidrag 55.200 more personal income. Personal income is
    // 480.000 − 38.400 + 55.200 = 496.800, below the mellemskat threshold: kommune 25 % + bundskat 12,01 %
    expect(b.am).toBeCloseTo(a.am, 6);
    expect(b.incomeTax + b.am - a.incomeTax - a.am).toBeCloseTo(55_200 * (0.25 + R.bund), 2);
    expect(b.pension).toBeCloseTo(a.pension, 2);
    expect(b.pension53).toBeCloseTo(b.pension, 2);
    expect(a.pension53).toBe(0);
  });

  it('the return is capital income on the tax bill, with no PAL-skat', () => {
    // retired, no other income: 3 M kr at 5 % a year
    const I = { salary: 0, retireAge: 40, pension: 3_000_000, penReturn: 0.05 };
    const a = year(base(I), 2027), b = year(base({ ...I, pensionScheme: '53a' }), 2027);
    const ret = a.palTax / R.pal; // the same gross return in both before tax
    expect(ret).toBeGreaterThan(140_000);
    expect(b.palTax).toBe(0);
    expect(b.pension53Return).toBeCloseTo(ret, 2);
    expect(a.incomeTax).toBe(0);
    // capital income only: kommune and bundskat above the personfradrag; above 55.000 kr it is in the
    // mellemskat base, which stays below 641.200 kr
    expect(b.incomeTax).toBeCloseTo((0.25 + R.bund) * (ret - 54_100), 2);
    // the tax is paid from your money, not from the pension
    expect(b.pension).toBeCloseTo(a.pension + a.palTax, 2);
  });

  it('payouts are tax-free', () => {
    const I = base({ salary: 0, retireAge: 40, pension: 1_000_000, pensionScheme: '53a' });
    const r = year(I, 2056); // age 69, inside the payout period
    expect(r.penPay).toBeGreaterThan(0);
    expect(r.penPayFree).toBeCloseTo(r.penPay, 6);
    expect(r.incomeTax + r.am).toBe(0);
  });

  it('a part still in an ordinary scheme pays out taxed, the rest tax-free', () => {
    // 1 M kr, of which 400.000 ordinary: 60 % of each payout is tax-free
    const I = base({ salary: 0, retireAge: 40, pension: 1_000_000, pensionScheme: '53a', ordinaryNow: 400_000 });
    const r = year(I, 2054); // payouts start on the 67th birthday, 1 January 2054
    expect(r.penPayFree / r.penPay).toBeCloseTo(0.6, 9);
    expect(r.pension53 / r.pension).toBeCloseTo(0.6, 9);
  });

  it('losses are carried forward, not deducted', () => {
    const rows = run(base({ salary: 0, retireAge: 40, pension: 1_000_000, penReturn: -0.02, pensionScheme: '53a' })).years;
    expect(rows.every(r => r.pension53Return === 0 && r.palTax === 0)).toBe(true);
    expect(rows[0].incomeTax).toBe(0);
  });

  it('abroad, Denmark no longer taxes the return; new contributions are salary there, or go to a plan there', () => {
    // moving to the generic country on 1 January 2028
    const I = base({ pension: 1_000_000, penReturn: 0.05, pensionScheme: '53a',
      career: [{ ...CAREER_DEFAULTS, kind: 'move', name: 'Move', from: '2028-01-01', to: '2028-01-01', country: 'flat' }] });
    const [y27, y28] = run(I).years;
    expect(y27.pension53Return).toBeGreaterThan(0);
    expect(y28.pension53Return).toBe(0);
    // 2027's contributions went to § 53 A; in 2028 there is no plan there: they are paid as salary
    expect(y27.pension - y27.pension53).toBeCloseTo(0, 2);
    expect(y28.pension - y28.pension53).toBeCloseTo(0, 2);
    // with a company plan there, 2028's contributions go into it
    const l28 = run({ ...I, abroadPension: 'local' }).years[1];
    expect(l28.pensionAbroad).toBeGreaterThan(55_000);
    expect(l28.pension - l28.pension53).toBeCloseTo(l28.pensionAbroad, 2);
  });

  it('an ordinary plan is unchanged by the § 53 A setting being absent', () => {
    const I = base({ pension: 500_000, penReturn: 0.05 });
    const { pensionScheme: _s, ordinaryNow: _o, ...old } = I;
    expect(run(old as Inputs).years.at(-1)!.netWorth).toBeCloseTo(run(I).years.at(-1)!.netWorth, 6);
  });
  it('living abroad, the payouts are taxed by that country as pension income', () => {
    // 3 M kr in § 53 A, no return, paid over 10 years from the 67th birthday (1 January 2054): 300.000 kr a year
    const move = { ...CAREER_DEFAULTS, id: 'm', kind: 'move' as const, name: 'Move', from: '2028-01-01', to: '2028-01-01', country: 'es' as const };
    const I = base({ salary: 0, retireAge: 40, pension: 3_000_000, pensionScheme: '53a', esRegion: 'madrid', eurDkk: 7.46, career: [move] });
    const r = year(I, 2056), dk = year({ ...I, career: [] }, 2056);
    expect(r.country).toBe('es');
    expect(r.penPay).toBeCloseTo(300_000, 2);
    expect(r.penPayFree).toBe(0);
    // Spain's own rule on that pension income alone: work income on the general scale
    const es = getTaxSystem(I, 'es').incomeTax({ salary: 0, pensionContrib: 0, pensionOwn: 0, pensionTaxed: 0, year: 2056, pensionPay: 300_000, statePension: 0, nki: 0, age: 69, kommune: 0, kirke: 0, f: 1 });
    expect(es.total).toBeGreaterThan(0);
    expect(r.incomeTax).toBeCloseTo(es.total, 0);
    // staying in Denmark the same payout is tax-free
    expect(dk.penPayFree).toBeCloseTo(300_000, 2);
    expect(dk.incomeTax).toBe(0);
  });
});
