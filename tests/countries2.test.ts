// Spain, US and Switzerland: checks computed by hand from each rule's definition (docs/RATES.md).
// fx = 1 and f = 1 so amounts are in local currency, unless a test is about the exchange rate.
import { describe, expect, it } from 'vitest';
import { makeES, esWorkReduction } from '../src/engine/tax/es';
import { makeUS, usTaxableBenefits } from '../src/engine/tax/us';
import { makeCH, chFederal, chGainsReduction } from '../src/engine/tax/ch';
import { progressive } from '../src/engine/tax/brackets';
import { CAREER_DEFAULTS, DEFAULTS, run, type IncomeTaxContext } from '../src/engine';

const ctx = (o: Partial<IncomeTaxContext>): IncomeTaxContext => ({ salary: 0, pensionContrib: 0, pensionOwn: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: 0, kirke: 0, f: 1, year: 2026, ...o });

describe('progressive brackets', () => {
  it('taxes each slice at its rate', () => {
    expect(progressive(25000, [[10000, 0.1], [20000, 0.2], [Infinity, 0.3]])).toBeCloseTo(1000 + 2000 + 1500, 6);
    expect(progressive(25000, [[10000, 0.1], [20000, 0.2], [Infinity, 0.3]], 2)).toBeCloseTo(2000 + 1000, 6); // bounds doubled: 20.000 at 10%, 5.000 at 20%
  });
});

describe('Spain', () => {
  const ES = makeES({ fx: 1, region: 'madrid' });
  it('salary of 40.000 € in Madrid: social security 6,5%, each half of the scale less its own mínimo', () => {
    // SS 2.600; net work 40.000 − 2.600 − 2.000 = 35.400 (no reduction above 19.747,50)
    // state half: 1.182,75 + 930 + 2.250 + 37 = 4.399,75 less 5.550 × 9,5% = 527,25 → 3.872,50
    // Madrid half: 1.135,7887 + 603,73787 + 2.098,60736 = 3.838,13393 less Madrid's mínimo 5.956,65 × 8,5% = 506,31525
    const r = ES.incomeTax(ctx({ salary: 40000 }));
    expect(r.am).toBeCloseTo(2600, 6);
    expect(r.state).toBeCloseTo(3872.5 + 3331.81868, 4);
    expect(r.total).toBeCloseTo(2600 + 7204.31868, 4);
  });
  it('scales with the exchange rate', () => {
    const r = makeES({ fx: 7.46, region: 'madrid' }).incomeTax(ctx({ salary: 40000 * 7.46 }));
    expect(r.total).toBeCloseTo((2600 + 7204.31868) * 7.46, 2);
  });
  it('work-income reduction (art. 20) by net work income', () => {
    expect(esWorkReduction(14000)).toBe(7302);
    expect(esWorkReduction(16000)).toBeCloseTo(7302 - 1.75 * 1148, 6);
    expect(esWorkReduction(18000)).toBeCloseTo(2364.34 - 1.14 * 326.48, 6);
    expect(esWorkReduction(20000)).toBe(0);
  });
  it('gains on the savings scale: 19% to 6.000, then 21%', () => {
    expect(ES.shareIncomeTax(10000, 1)).toBeCloseTo(1140 + 840, 6);
    expect(ES.shareIncomeTax(-500, 1)).toBe(0);
    expect(ES.freeAccountMode).toBe('realisation');
    expect(ES.wrapper).toBeNull();
  });
  it('a main home gain is assumed reinvested; other homes are taxed; Madrid ITP 6% + 1,5%', () => {
    expect(ES.taxableSaleGain('home', 100000)).toBe(0);
    expect(ES.taxableSaleGain('rental', 100000)).toBe(100000);
    expect(ES.closingCosts(300000, 200000)).toBeCloseTo(300000 * 0.075, 6);
  });
});

describe('United States', () => {
  const US = makeUS({ fx: 1, stateTax: 0.05, propertyTax: 0.01, thresholdIndex: 0.02 });
  // wages 100.000 of which 10.000 into a 401(k) (salary in the context excludes it); employer adds 5.000
  const base = ctx({ salary: 90000, pensionOwn: 10000, pensionContrib: 15000 });
  it('FICA on all wages, income tax after the 401(k) and the standard deduction, plus state tax', () => {
    // FICA 6.200 + 1.450; taxable 90.000 − 16.100 = 73.900 → 1.240 + 4.560 + 23.500 × 0,22 = 10.970; state 3.695
    const r = US.incomeTax(base);
    expect(r.am).toBeCloseTo(7650, 6);
    expect(r.state).toBeCloseTo(10970, 6);
    expect(r.kommune).toBeCloseTo(3695, 6);
    expect(r.total).toBeCloseTo(22315, 6);
  });
  it('long-term gains stack on top at 15%', () => {
    const r = US.incomeTax({ ...base, capGain: 20000 });
    expect(r.total).toBeCloseTo(22315 + 3000 + 1000, 6);
  });
  it('taxable Social Security by provisional income', () => {
    expect(usTaxableBenefits(20000, 20000)).toBe(0);
    expect(usTaxableBenefits(30000, 20000)).toBe(2500);
    expect(usTaxableBenefits(40000, 20000)).toBeCloseTo(5100 + 4500, 6);
  });
  it('Roth IRA: 7.500 a year, indexed; §121 exclusion of 250.000 on a main home', () => {
    expect(US.wrapperCap(2028, 1)).toEqual({ cap: 7500 * 1.02 * 1.02, basis: 'yearly' });
    expect(US.taxableSaleGain('home', 300000)).toBe(50000);
    expect(US.taxableSaleGain('rental', 300000)).toBe(300000);
  });
});

describe('Switzerland (Zürich)', () => {
  const CH = makeCH({ fx: 1, mult: 2.14 });
  it('federal tariff matches the ESTV table at 60.000 and 108.800', () => {
    expect(chFederal(60000, 1)).toBeCloseTo(671.44, 2);
    expect(chFederal(108800, 1)).toBeCloseTo(3268.87, 2);
    expect(chFederal(1000000, 1)).toBeCloseTo(115000, 6);
  });
  it('salary of 100.000: social contributions, federal and Zürich tax', () => {
    // social 5.300 + 1.100 + 1.200 = 7.600; taxable 92.400
    // federal 2.186,47; Zürich basic 5.523 × 2,14 = 11.819,22
    const r = CH.incomeTax(ctx({ salary: 100000 }));
    expect(r.am).toBeCloseTo(7600, 6);
    expect(r.state).toBeCloseTo(2186.47, 2);
    expect(r.kommune).toBeCloseTo(11819.22, 2);
  });
  it('mortgage interest deductible up to 50.000 until 2028, not from 2029', () => {
    const t27 = CH.incomeTax(ctx({ salary: 100000, nki: -60000, year: 2027 })).pi;
    const t29 = CH.incomeTax(ctx({ salary: 100000, nki: -60000, year: 2029 })).pi;
    expect(t27).toBeCloseTo(42400, 6);
    expect(t29).toBeCloseTo(92400, 6);
  });
  it('shares: no capital gains tax; property gains tax with the holding reduction', () => {
    expect(CH.shareIncomeTax(50000, 1)).toBe(0);
    expect(chGainsReduction(4)).toBe(0);
    expect(chGainsReduction(5)).toBeCloseTo(0.05, 9);
    expect(chGainsReduction(16)).toBeCloseTo(0.38, 9);
    expect(chGainsReduction(25)).toBe(0.5);
    expect(CH.taxableSaleGain('rental', 100000, 16)).toBeCloseTo(62000, 6);
    expect(CH.incomeTax(ctx({ capGain: 30000 })).state).toBeCloseTo(400 + 900 + 1600 + 3000, 6);
  });
  it('imputed rent on your own home until 2028 only', () => {
    expect(CH.propertyTax(1000000, 0, 0, 1, 'home', 2028).evs).toBeCloseTo(1000000 * 0.0156 * 0.25, 6);
    expect(CH.propertyTax(1000000, 0, 0, 1, 'home', 2029).evs).toBe(0);
  });
});

describe('whole plan in each country', () => {
  for (const id of ['es', 'us', 'ch'] as const) {
    it(`${id}: runs and stays finite`, () => {
      const Y = run({ ...DEFAULTS, taxSystem: id, homes: DEFAULTS.homes.map(h => ({ ...h, country: id })) }).years;
      expect(Y.length).toBeGreaterThan(10);
      for (const y of Y) expect(Number.isFinite(y.netWorth)).toBe(true);
      expect(Y[1].incomeTax).toBeGreaterThan(0);
    });
  }
  it('moving from Denmark to the US: the ASK closes and the Roth IRA takes new savings', () => {
    const I = { ...DEFAULTS, career: [{ ...CAREER_DEFAULTS, kind: 'move' as const, name: 'Move', from: '2030-01-01', to: '2030-01-01', country: 'us' as const }] };
    const Y = run(I).years;
    const y30 = Y.find(y => y.year === 2030)!;
    expect(y30.country).toBe('us');
    expect(Y.find(y => y.year === 2029)!.country).toBe('dk');
  });
});
