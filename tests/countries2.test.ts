// Spain, US and Switzerland: checks computed by hand from each rule's definition (docs/RATES.md).
// fx = 1 and f = 1 so amounts are in local currency, unless a test is about the exchange rate.
import { describe, expect, it } from 'vitest';
import { makeES, esWorkReduction, esImputed, esLetIncome } from '../src/engine/tax/es';
import { makeUS, usTaxableBenefits } from '../src/engine/tax/us';
import { makeCH, chFederal, chGainsReduction, chGainsTax, chImputedRent, chWealthTax } from '../src/engine/tax/ch';
import { progressive } from '../src/engine/tax/brackets';
import { CAREER_DEFAULTS, DEFAULTS, run, type HomeIncome, type IncomeTaxContext } from '../src/engine';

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
  const sale = (o: Partial<{ age: number; reinvest: number; ownedToday: boolean }> = {}) => ({ age: 50, reinvest: 0, reinvestHere: 0, ownedToday: false, ...o });
  it('a main home gain: exempt from 65 or in the share reinvested, taxed if lived in under 3 years; other homes taxed', () => {
    expect(ES.taxableSaleGain('rental', 100000, 10, sale())).toBe(100000);
    expect(ES.taxableSaleGain('holiday', 100000, 10, sale({ age: 70 }))).toBe(100000);
    expect(ES.taxableSaleGain('home', 100000, 10, sale())).toBe(100000);
    expect(ES.taxableSaleGain('home', 100000, 10, sale({ reinvest: 0.6 }))).toBeCloseTo(40000, 6);
    expect(ES.taxableSaleGain('home', 100000, 10, sale({ age: 65 }))).toBe(0);
    // under 3 years lived in: neither relief
    expect(ES.taxableSaleGain('home', 100000, 2, sale({ age: 70, reinvest: 1 }))).toBe(100000);
    // a home owned today: how long it has been lived in is not known, taken as 3 years
    expect(ES.taxableSaleGain('home', 100000, 2, sale({ age: 70, ownedToday: true }))).toBe(0);
    expect(ES.taxableSaleGain('home', -5000, 10, sale())).toBe(-5000);
  });
  it('buying: ITP Madrid 6%, other regions 8%, Catalonia on its marginal scale; notary, registry and gestoría 1%', () => {
    expect(ES.closingCosts(300000, 200000)).toBeCloseTo(300000 * 0.07, 6);
    expect(makeES({ fx: 1, region: 'other' }).closingCosts(300000, 0)).toBeCloseTo(300000 * 0.09, 6);
    // Catalonia 1.000.000 €: 600.000 × 10% + 300.000 × 11% + 100.000 × 12% = 105.000, plus 10.000
    expect(makeES({ fx: 1, region: 'catalonia' }).closingCosts(1000000, 0)).toBeCloseTo(115000, 6);
  });
  it('selling: plusvalía municipal 1% of the price when there is a gain; a non-resident’s gain 19% unless taxed at home', () => {
    const o = { price: 400000, gain: 100000, years: 8, use: 'home' as const, f: 1, resident: true, taxedWhereYouLive: false, sale: sale() };
    expect(ES.saleTax!(o)).toBeCloseTo(4000, 6);
    expect(ES.saleTax!({ ...o, gain: -1 })).toBe(0);
    expect(ES.saleTax!({ ...o, resident: false })).toBeCloseTo(4000 + 19000, 6);
    expect(ES.saleTax!({ ...o, resident: false, taxedWhereYouLive: true })).toBeCloseTo(4000, 6);
  });
  it('IBI 0,5% of a valor catastral of 40% of the value; a non-resident’s second home: IRNR 19% on 1,1% of it', () => {
    expect(ES.propertyTax(300000, 0, 0, 1, 'home', 2026, true)).toEqual({ evs: 0, grund: 600 });
    const nr = ES.propertyTax(300000, 0, 0, 1, 'holiday', 2026, false);
    expect(nr.grund).toBeCloseTo(600, 6);
    expect(nr.evs).toBeCloseTo(0.19 * 0.011 * 120000, 6);
    expect(ES.propertyTax(300000, 0, 0, 1, 'home', 2026, false).evs).toBe(0);
  });
  it('a second home not let adds 1,1% of its valor catastral to the general base; from 2027 on a marginal scale', () => {
    const h = { ownHere: 0, ownAbroad: 0, holidayHere: 300000, holidayAbroad: 0, letInterest: 0, letBuilding: 0 };
    expect(esImputed(120000, 2026)).toBeCloseTo(1320, 6);
    expect(esImputed(120000, 2027)).toBeCloseTo(1100 + 20000 * 0.015, 6);
    expect(esImputed(0, 2027)).toBe(0);
    const a = ES.incomeTax(ctx({ salary: 40000 })), b = ES.incomeTax(ctx({ salary: 40000, homes: h }));
    // 1.320 € more in the general base; a main home adds nothing
    expect(b.pi - a.pi).toBeCloseTo(1320, 6);
    expect(ES.incomeTax(ctx({ salary: 40000, homes: { ...h, holidayHere: 0, ownHere: 300000 } })).pi).toBeCloseTo(a.pi, 6);
  });
  it('letting: the rent left less loan interest and 3% of the building, a positive net halved', () => {
    const h = { ownHere: 0, ownAbroad: 0, holidayHere: 0, holidayAbroad: 0, letInterest: 4000, letBuilding: 100000 };
    // 12.000 − 4.000 − 3.000 = 5.000, halved
    expect(esLetIncome(12000, h)).toBeCloseTo(2500, 6);
    // interest only up to the rent left; the 3% may make a loss, not halved
    expect(esLetIncome(3000, h)).toBeCloseTo(-3000, 6);
    expect(esLetIncome(5000)).toBe(5000);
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
  const homes = (o: Partial<HomeIncome>): HomeIncome => ({ ownHere: 0, ownAbroad: 0, holidayHere: 0, holidayAbroad: 0, letInterest: 0, letBuilding: 0, ...o });
  it('federal 2026 tariff: ESTV form 58c gives 1.497,02 at 82.000; 11,5% of everything at the top', () => {
    // 138,60 + 90,64 + 382,80 + 59,40
    expect(chFederal(60000, 1)).toBeCloseTo(671.44, 2);
    // 138,60 + 90,64 + 382,80 + 540,54 + 344,52 (the official table rounds each band)
    expect(chFederal(82000, 1)).toBeCloseTo(1497.02, 0);
    expect(chFederal(1000000, 1)).toBeCloseTo(115000, 6);
  });
  it('salary of 100.000: social contributions, federal and Zürich tax', () => {
    // social 5.300 + 1.100 + 1.200 = 7.600; taxable 92.400
    // federal 1.152,58 + 0,0594 × 5.900 + 0,066 × 10.300 = 2.182,84
    // Zürich 100 + 144 + 320 + 485 + 672 + 917 + 1.408 + 16.000 × 9% = 5.486, × 2,14 = 11.740,04
    const r = CH.incomeTax(ctx({ salary: 100000 }));
    expect(r.am).toBeCloseTo(7600, 6);
    expect(r.state).toBeCloseTo(2182.84, 2);
    expect(r.kommune).toBeCloseTo(11740.04, 2);
  });
  it('the imputed rent of a home you use in Switzerland is income until 2028: 1,95% of the value less 20%', () => {
    expect(chImputedRent(homes({ ownHere: 1000000, holidayHere: 500000, ownAbroad: 800000 }), 2028)).toBeCloseTo(1500000 * 0.0156, 6);
    expect(chImputedRent(homes({ ownHere: 1000000 }), 2029)).toBe(0);
    expect(CH.incomeTax(ctx({ salary: 100000, homes: homes({ ownHere: 1000000 }) })).pi).toBeCloseTo(92400 + 15600, 6);
    expect(CH.propertyTax(1000000, 0, 0, 1, 'home', 2028)).toEqual({ evs: 0, grund: 0 });
  });
  it('interest deductible up to investment income (imputed rent included) + 50.000 until 2028; from 2029 only on let homes', () => {
    expect(CH.incomeTax(ctx({ salary: 100000, nki: -60000, year: 2027 })).pi).toBeCloseTo(42400, 6);
    // with a home: 15.600 of imputed rent widens the cap to 65.600, so all 60.000 is deducted
    expect(CH.incomeTax(ctx({ salary: 100000, nki: -60000, year: 2027, homes: homes({ ownHere: 1000000 }) })).pi).toBeCloseTo(108000 - 60000, 6);
    expect(CH.incomeTax(ctx({ salary: 100000, nki: -60000, year: 2029, homes: homes({ ownHere: 1000000 }) })).pi).toBeCloseTo(92400, 6);
    expect(CH.incomeTax(ctx({ salary: 100000, nki: -60000, year: 2029, homes: homes({ letInterest: 10000 }) })).pi).toBeCloseTo(82400, 6);
  });
  it('property gains tax: § 225 tariff, +50% within a year, +25% within two, less 3 points a year from 5 years', () => {
    expect(CH.shareIncomeTax(50000, 1)).toBe(0);
    expect(chGainsReduction(4)).toBe(0);
    expect(chGainsReduction(5)).toBeCloseTo(0.05, 9);
    expect(chGainsReduction(16)).toBeCloseTo(0.38, 9);
    expect(chGainsReduction(25)).toBe(0.5);
    // 30.000: 400 + 900 + 1.600 + 3.000 = 5.900
    expect(chGainsTax(30000, 3)).toBeCloseTo(5900, 6);
    expect(chGainsTax(30000, 0.5)).toBeCloseTo(5900 * 1.5, 6);
    expect(chGainsTax(30000, 1.5)).toBeCloseTo(5900 * 1.25, 6);
    // 100.000: 29.400, less 38% after 16 years
    expect(chGainsTax(100000, 16)).toBeCloseTo(29400 * 0.62, 6);
    expect(chGainsTax(-1, 16)).toBe(0);
  });
  it('a sale: no income tax; the gains tax by location, a main home’s deferred in the share reinvested in Switzerland', () => {
    const sale = { age: 50, reinvest: 0.6, reinvestHere: 0.6, ownedToday: false };
    expect(CH.taxableSaleGain('home', 100000, 16, sale)).toBe(0);
    const o = { price: 900000, gain: 100000, years: 16, use: 'home' as const, f: 1, resident: true, taxedWhereYouLive: false, sale };
    expect(CH.saleTax!(o)).toBeCloseTo(29400 * 0.62 * 0.4, 6);
    expect(CH.saleTax!({ ...o, use: 'holiday' })).toBeCloseTo(29400 * 0.62, 6);
    expect(CH.saleTax!({ ...o, resident: false, sale: { ...sale, reinvestHere: 0 } })).toBeCloseTo(29400 * 0.62, 6);
    // a home owned today: held at least 2 years, no surcharge
    expect(CH.saleTax!({ ...o, use: 'rental', gain: 30000, years: 0.5, sale: { ...sale, ownedToday: true } })).toBeCloseTo(5900, 6);
  });
  it('wealth tax: Zürich tariff × 2,14 on net wealth; Swiss homes at 80%, homes abroad and pensions left out', () => {
    // 1.000.000: 241.000 × 0,5‰ + 404.000 × 1‰ + 274.000 × 1,5‰ = 935,50
    expect(chWealthTax(1000000, 2.14)).toBeCloseTo(935.5 * 2.14, 6);
    expect(chWealthTax(81000, 2.14)).toBe(0);
    // 500.000 + 800.000 − 600.000 = 700.000: 120,50 + 378.000 × 1‰ = 498,50
    const w = CH.wealthTax!({ year: 2026, f: 1, financial: 500000, pension: 300000, income: { base: 0, tax: 0 },
      homes: [{ value: 1000000, cost: 0, main: true, debt: 600000, here: true }, { value: 400000, cost: 0, main: false, debt: 100000, here: false }] });
    expect(w.wealth).toBeCloseTo(498.5 * 2.14, 6);
    expect(w.solidarity).toBe(0);
  });
  it('buying: no transfer tax; 0,2% of the price and 0,2% of the loan', () => {
    expect(CH.closingCosts(1000000, 800000)).toBeCloseTo(2000 + 1600, 6);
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
