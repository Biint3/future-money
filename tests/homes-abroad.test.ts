// Homes in Spain and Switzerland through a whole plan: sale taxes, reinvestment, imputed rent and wealth tax.
// Exchange rates of 1 and no inflation, so amounts are in euros or francs as the rules state them.
import { describe, it, expect } from 'vitest';
import { run, EXAMPLE_DEFAULTS, HOME_DEFAULTS, type Home, type Inputs } from '../src/engine';
import { chGainsTax, chWealthTax } from '../src/engine/tax/ch';

const BASE: Inputs = {
  ...EXAMPLE_DEFAULTS,
  startDate: '2027-01-01', birthDate: '1967-01-01', retireAge: 60, endAge: 66,
  salary: 0, living: 0, yearly: 0, rent: 0, invest: 0, sweep: false,
  cash: 1_000_000, ask: 0, depot: 0, pension: 0, statePension: 0, payoutAge: 100,
  inflation: 0, cashRate: 0, thresholdIndex: 0, homes: [], eurDkk: 1, chfDkk: 1, esRegion: 'madrid', chMultiplier: 2.14,
};
const H = (over: Partial<Home>): Home => ({
  ...HOME_DEFAULTS, ownedNow: true, price: 1_000_000, basis: 800_000, appreciation: 0, ownerCosts: 0, utilities: 0,
  maintenance: 0, grundPromille: 0, otherClosing: 0, mortgageDebt: 0, bankDebt: 0, sellCostPct: 0, ...over,
});
// a new home bought for cash
const NEW = (country: Home['country'], price: number, buyDate: string): Home => H({ name: 'New', country, ownedNow: false, price, buyDate, downPct: 1, mortgagePct: 0 });

describe('Switzerland: selling a home', () => {
  const ch = (homes: Home[]) => run({ ...BASE, taxSystem: 'ch', homes }).years;
  it('the gains tax on 200.000 is 69.400 (a home owned today taken as held 2 years: no surcharge)', () => {
    const r = ch([H({ country: 'ch', sell: true, sellDate: '2029-01-01' })]);
    expect(chGainsTax(200_000, 2)).toBeCloseTo(69_400, 6);
    expect(r[2].homes[0].saleTax).toBeCloseTo(69_400, 4);
    expect(r[2].homes[0].taxableGain).toBe(0);
    expect(r[2].propTax).toBeCloseTo(69_400, 4);
  });
  it('a new Swiss home within two years takes half the proceeds: half the tax is deferred', () => {
    const r = ch([H({ country: 'ch', sell: true, sellDate: '2029-01-01' }), NEW('ch', 500_000, '2030-06-01')]);
    expect(r[2].homes[0].saleTax).toBeCloseTo(34_700, 4);
  });
  it('a new home abroad defers nothing', () => {
    const r = ch([H({ country: 'ch', sell: true, sellDate: '2029-01-01' }), NEW('es', 500_000, '2030-06-01')]);
    expect(r[2].homes[0].saleTax).toBeCloseTo(69_400, 4);
  });
});

describe('Switzerland: owning a home', () => {
  it('its imputed rent is the only income: the whole income tax is the home’s, and none from 2029', () => {
    const r = run({ ...BASE, taxSystem: 'ch', homes: [H({ country: 'ch' })] }).years;
    expect(r[0].incomeTax).toBeGreaterThan(0);
    expect(r[0].homes[0].imputedTax).toBeCloseTo(r[0].incomeTax, 4);
    expect(r[0].propTax).toBe(0);
    const y29 = r.find(y => y.year === 2029)!;
    expect(y29.incomeTax).toBe(0);
    expect(y29.homes[0].imputedTax).toBe(0);
  });
  it('wealth tax on cash and the home at 80% of its value', () => {
    const r = run({ ...BASE, taxSystem: 'ch', homes: [H({ country: 'ch' })] }).years;
    const y29 = r.find(y => y.year === 2029)!;
    // no income from 2029: cash at the end of 2028 is what is left, the home counts 800.000
    const cash = r.find(y => y.year === 2028)!.cash;
    expect(y29.wealthTax).toBeCloseTo(chWealthTax(cash + 800_000, 2.14), 4);
  });
});

describe('Spain: owning and selling a home', () => {
  const es = (homes: Home[], over: Partial<Inputs> = {}) => run({ ...BASE, taxSystem: 'es', ...over, homes }).years;
  it('IBI 0,5% of a valor catastral of 40%: 2.000 a year on 1.000.000', () => {
    expect(es([H({ country: 'es' })])[0].propTax).toBeCloseTo(2000, 6);
  });
  it('a main home sold at 62 with nothing reinvested: the 200.000 gain is taxed, plus plusvalía 1% of the price', () => {
    const r = es([H({ country: 'es', sell: true, sellDate: '2029-01-01' })]);
    expect(r[2].homes[0].taxableGain).toBeCloseTo(200_000, 4);
    expect(r[2].homes[0].saleTax).toBeCloseTo(10_000, 4);
  });
  it('a new main home within two years taking 60% of the proceeds: 40% of the gain taxed', () => {
    const r = es([H({ country: 'es', sell: true, sellDate: '2029-01-01' }), NEW('es', 600_000, '2030-06-01')]);
    expect(r[2].homes[0].taxableGain).toBeCloseTo(80_000, 4);
  });
  it('sold at 65 or older: exempt', () => {
    const r = es([H({ country: 'es', sell: true, sellDate: '2029-01-01' })], { birthDate: '1960-01-01', endAge: 75 });
    expect(r[2].homes[0].taxableGain).toBe(0);
  });
  it('a second home not let: its imputed income is taxed, the main home’s is not', () => {
    // 1,1% × 400.000 = 4.400 of imputed income uses up part of the mínimo the interest would otherwise use
    const rich = es([H({ country: 'es', use: 'holiday' }), H({ name: 'Main', country: 'es', use: 'home' })], { cash: 3_000_000, cashRate: 0.03 });
    expect(rich[0].homes[0].imputedTax).toBeGreaterThan(0);
    expect(rich[0].homes[1].imputedTax).toBe(0);
  });
});
