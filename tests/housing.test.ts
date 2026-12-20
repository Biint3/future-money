import { describe, it, expect } from 'vitest';
import { run, annuity, migrateInputs, EXAMPLE_DEFAULTS, HOME_DEFAULTS, DK_2026 as R, type Home, type Inputs } from '../src/engine';

// A quiet baseline: retired, no income, no spending, no investing, no inflation or cash interest,
// so every change in cash comes from housing and the taxes on it.
const BASE: Inputs = {
  ...EXAMPLE_DEFAULTS,
  startDate: '2027-01-01', birthDate: '1967-01-01', retireAge: 60, endAge: 64,
  salary: 0, living: 0, yearly: 0, rent: 0, invest: 0, sweep: false,
  cash: 1_000_000, ask: 0, depot: 0, pension: 0, statePension: 0, payoutAge: 100,
  inflation: 0, cashRate: 0, thresholdIndex: 0, kommune: 0.2339, kirke: 0, homes: [],
};
// A home with no running costs, no growth and no loans unless a test adds them.
const H = (over: Partial<Home>): Home => ({
  ...HOME_DEFAULTS, ownedNow: true, price: 2_000_000, appreciation: 0, ownerCosts: 0, utilities: 0,
  maintenance: 0, grundPromille: 0, otherClosing: 0, mortgageDebt: 0, bankDebt: 0, sellCostPct: 0, ...over,
});
const go = (homes: Home[], over: Partial<Inputs> = {}) => run({ ...BASE, ...over, homes });
const evs = (value: number) => R.evsLow * R.assessFactor * value; // below the 10,018,000 kr threshold

describe('selling a home', () => {
  it('turns its value minus selling costs into cash on 1 January of the sale year', () => {
    const r = go([H({ sell: true, sellDate: '2028-01-01', sellCostPct: 0.02 })]).years;
    // 2027: ejendomsværdiskat 0.51% × 80% × 2,000,000 = 8,160 kr
    expect(r[0].propTax).toBeCloseTo(8160, 6);
    expect(r[0].cash).toBeCloseTo(1_000_000 - 8160, 6);
    // 2028: + 2,000,000 × 0.98 = 1,960,000; the own home's gain is tax-free (parcelhusreglen)
    expect(r[1].saleNet).toBeCloseTo(1_960_000, 6);
    expect(r[1].cash).toBeCloseTo(1_000_000 - 8160 + 1_960_000, 6);
    expect(r[1].incomeTax).toBe(0);
    expect([r[1].home, r[1].equity, r[1].propTax]).toEqual([0, 0, 0]);
  });
  it('taxes a rental’s gain as capital income', () => {
    const r = go([H({ use: 'rental', basis: 1_500_000, sell: true, sellDate: '2028-01-01', sellCostPct: 0.02 })]).years;
    expect(r[0].propTax).toBe(0); // no ejendomsværdiskat on a home let all year
    // gain 1,960,000 − 1,500,000 = 460,000 kr capital income, no personal income:
    // kommune 23.39% and bundskat 12.01% on 460,000 − 54,100 personfradrag; below the mellemskat threshold
    const tax = (0.2339 + R.bund) * (460_000 - R.personfradrag);
    expect(r[1].incomeTax).toBeCloseTo(tax, 4);
    expect(r[1].cash).toBeCloseTo(1_000_000 + 1_960_000 - tax, 4);
  });
  it('repays the loans out of the sale', () => {
    const L = 1_000_000, i = 0.04 / 12, pay = annuity(L, 0.04, 240);
    const owed = L * (1 + i) ** 12 - pay * ((1 + i) ** 12 - 1) / i; // balance after 12 payments
    const r = go([H({ mortgageDebt: L, mortgageRate: 0.04, bidrag: 0, mortgageTerm: 20, sell: true, sellDate: '2028-01-01' })]).years;
    expect(r[0].mortgage).toBeCloseTo(owed, 4);
    expect(r[0].homes[0].interest).toBeCloseTo(12 * pay - (L - owed), 4);
    expect(r[1].saleNet).toBeCloseTo(2_000_000 - owed, 4);
    expect(r[1].debt).toBe(0);
  });
  it('funds a purchase in the same year', () => {
    const sellOld = H({ name: 'Old', price: 3_000_000, sell: true, sellDate: '2028-01-01' });
    const buyNew = H({ name: 'New', ownedNow: false, buyDate: '2028-01-01', price: 4_000_000, downPct: 0.2, mortgagePct: 0.8 });
    const withSale = go([sellOld, buyNew], { cash: 100_000 });
    expect(withSale.buyShortfall).toBe(0);
    const keepOld = go([{ ...sellOld, sell: false }, buyNew], { cash: 100_000 });
    expect(keepOld.buyShortfall).toBeGreaterThan(0);
    expect(keepOld.buyShortfallYear).toBe(2028);
  });
});

describe('buying a home', () => {
  it('grows today’s price by home price growth to the purchase year', () => {
    const r = go([H({ ownedNow: false, buyDate: '2030-01-01', price: 2_000_000, appreciation: 0.03, otherClosing: 40_000, downPct: 0.05, mortgagePct: 0.8 })],
      { inflation: 0.02, cash: 5_000_000 }).years;
    const P = 2_000_000 * 1.03 ** 3;              // 2030 is three years after 2027
    const loans = P * 0.95;                       // 80% realkredit + 15% bank loan
    const tinglysning = 1850 + 0.006 * P + 1825 + 0.0125 * loans;
    const other = 40_000 * 1.02 ** 3;             // other buying costs rise with inflation
    expect(r[3].homes[0].purchasePrice).toBeCloseTo(P, 4);
    expect(r[3].purchaseCash).toBeCloseTo(0.05 * P + tinglysning + other, 4);
    expect(r[2].home).toBe(0);
  });
});

describe('several homes', () => {
  it('stops rent only while you live in a home you own', () => {
    const r = go([H({ sell: true, sellDate: '2029-01-01' })], { rent: 9000 }).years;
    expect(r.map(y => y.rentPaid)).toEqual([0, 0, 108_000, 108_000, 108_000]);
    const holiday = go([H({ use: 'holiday' })], { rent: 9000 }).years;
    expect(holiday[0].rentPaid).toBe(108_000);
    expect(holiday[0].propTax).toBeCloseTo(evs(2_000_000), 6); // summer houses pay ejendomsværdiskat
  });
  it('can overlap, adding up values, loans and equity', () => {
    const r = go([H({ price: 2_000_000, mortgageDebt: 500_000, mortgageRate: 0.04, bidrag: 0 }), H({ use: 'holiday', price: 1_000_000 })]).years[0];
    expect(r.home).toBe(3_000_000);
    expect(r.equity).toBeCloseTo(3_000_000 - r.mortgage, 6);
    expect(r.propTax).toBeCloseTo(evs(2_000_000) + evs(1_000_000), 6);
  });
  it('taxes letting surplus as personal income with AM-bidrag', () => {
    const r = go([H({ use: 'rental', rentIncome: 10_000, ownerCosts: 2000 })]).years[0];
    // surplus 120,000 − 24,000 = 96,000; AM-bidrag 8% = 7,680; personal income 88,320
    const am = 0.08 * 96_000, pi = 96_000 - am;
    const tax = am + (0.2339 + R.bund) * (pi - R.personfradrag);
    expect(r.rentalIncome).toBe(120_000);
    expect(r.am).toBeCloseTo(am, 6);
    expect(r.incomeTax).toBeCloseTo(tax, 4);
    expect(r.cash).toBeCloseTo(1_000_000 + 120_000 - 24_000 - tax, 4);
  });
});

describe('migrating saved inputs', () => {
  it('turns the old single purchase into a home buying at the same price', () => {
    const old = { startYear: 2027, inflation: 0.02, buy: true, buyYear: 2030, price: 3_500_000, appreciation: 0.03, otherClosing: 40_000, downPct: 0.1 };
    const m = migrateInputs(old) as { homes: Home[] } & Record<string, unknown>;
    expect(m.homes).toHaveLength(1);
    expect(m.homes[0].price * 1.03 ** 3).toBeCloseTo(3_500_000, 6);
    expect(m.homes[0].otherClosing * 1.02 ** 3).toBeCloseTo(40_000, 6);
    expect(m.homes[0].downPct).toBe(0.1);
    expect('buy' in m || 'price' in m).toBe(false);
    expect(m.homes[0].buyDate).toBe('2030-01-01');
  });
  it('turns start year and age into a birth date, and purchase and sale years into 1 January', () => {
    const v22 = { startYear: 2027, startAge: 30, homes: [{ name: 'Flat', buyYear: 2029, sellYear: 2050, price: 1 }] };
    const m = migrateInputs(v22) as Record<string, unknown> & { homes: Record<string, unknown>[] };
    expect(m.birthDate).toBe('1997-01-01');
    expect('startYear' in m || 'startAge' in m).toBe(false);
    expect(m.homes[0]).toEqual({ name: 'Flat', buyDate: '2029-01-01', sellDate: '2050-01-01', price: 1 });
  });
  it('drops the home when no purchase was planned and leaves new inputs alone', () => {
    expect((migrateInputs({ buy: false, price: 1 }) as { homes: Home[] }).homes).toEqual([]);
    const fresh = { birthDate: '1990-05-05', homes: [{ buyDate: '2030-04-01' }], things: [] };
    expect(migrateInputs(fresh)).toEqual(fresh);
  });
});

describe('home value growth', () => {
  it('a home grows by its price growth each year; with no loans equity is the value', () => {
    const I: Inputs = { ...BASE, startDate: '2027-01-01', homes: [{ ...HOME_DEFAULTS, ownedNow: true, price: 3_000_000, mortgageDebt: 0, bankDebt: 0, appreciation: 0.04 }] };
    const Y = run(I).years;
    expect(Y[0].home).toBeCloseTo(3_000_000 * 1.04, 4);
    expect(Y[3].home).toBeCloseTo(3_000_000 * 1.04 ** 4, 4);
    expect(Y[3].equity).toBeCloseTo(Y[3].home, 4);
  });
  it('in today\'s money a home growing at the inflation rate keeps its value', () => {
    const I: Inputs = { ...BASE, startDate: '2027-01-01', inflation: 0.025, homes: [{ ...HOME_DEFAULTS, ownedNow: true, price: 3_000_000, mortgageDebt: 0, bankDebt: 0, appreciation: 0.025 }] };
    const Y = run(I).years;
    const last = Y.at(-1)!;
    expect(Y.length).toBeGreaterThan(3);
    expect(last.home / last.deflator).toBeCloseTo(3_000_000, 4);
  });
});

describe('property taxes from a sales prospectus', () => {
  it('the amounts given replace the ones worked out from the price', () => {
    // 3.350.000 kr: worked out, 0,51% of 80% = 13.668 kr; the prospectus (public valuation) says 7.956 and 5.349
    const y = go([H({ price: 3_350_000, evsYear: 7_956, grundYear: 5_349 })]).years[0].homes[0];
    expect(y.evs).toBeCloseTo(7_956, 6);
    expect(y.grund).toBeCloseTo(5_349, 6);
    expect(go([H({ price: 3_350_000 })]).years[0].homes[0].evs).toBeCloseTo(evs(3_350_000), 6);
  });
  it('they follow the value: 10% higher two years on after 5% a year', () => {
    const Y = go([H({ price: 3_350_000, evsYear: 8_000, grundYear: 5_000, appreciation: 0.05 })]).years;
    expect(Y[2].homes[0].evs).toBeCloseTo(8_000 * 1.05 ** 2, 0);
    expect(Y[2].homes[0].grund).toBeCloseTo(5_000 * 1.05 ** 2, 0);
  });
  it('a let home pays no ejendomsværdiskat even with an amount given', () => {
    expect(go([H({ use: 'rental', evsYear: 8_000 })]).years[0].homes[0].evs).toBe(0);
  });
});

describe('rentefradrag (interest deduction)', () => {
  // one year, a salary of 600,000 kr (below the mellemskat threshold), an interest-only loan of 2,000,000 kr at 4% and 1% bidrag:
  // 100,000 kr of negative capital income, worth the kommune rate on all of it and 8% more on 50,000 kr
  const loan = (over: Partial<Inputs> = {}) => go([H({ mortgageDebt: 2_000_000, mortgageRate: 0.04, bidrag: 0.01, ioYears: 10, mortgageTerm: 30 })],
    { salary: 600_000, retireAge: 99, endAge: 60, ...over }).years[0];
  it('saves the kommune rate on the interest, plus 8% on the first 50,000 kr', () => {
    const y = loan();
    expect(y.interestPaid).toBeCloseTo(100_000, 6);
    expect(y.interestRelief).toBeCloseTo(100_000 * 0.2339 + 50_000 * R.negKapNedslag, 0);
    expect(y.homes[0].interestRelief).toBeCloseTo(y.interestRelief, 6);
  });
  it('married with a partner: 8% more on all 100,000 kr', () => {
    const y = loan({ partner: true, married: true, partnerBirth: '1967-01-01', partnerSalary: 0, partnerRetireAge: 60 });
    expect(y.interestRelief).toBeCloseTo(100_000 * (0.2339 + R.negKapNedslag), 0);
  });
  it('is split between homes by their interest', () => {
    const y = go([H({ mortgageDebt: 1_500_000, mortgageRate: 0.04, bidrag: 0, ioYears: 10 }), H({ use: 'holiday', mortgageDebt: 500_000, mortgageRate: 0.04, bidrag: 0, ioYears: 10 })],
      { salary: 600_000, retireAge: 99, endAge: 60 }).years[0];
    expect(y.homes[0].interestRelief).toBeCloseTo(0.75 * y.interestRelief, 6);
    expect(y.homes[1].interestRelief).toBeCloseTo(0.25 * y.interestRelief, 6);
  });
});

describe('saved inputs from before the investment account mix', () => {
  it('"when sold" becomes 0% taxed yearly, "yearly" 100%', () => {
    expect(migrateInputs({ depotMode: 'realisation' })).toEqual({ depotLager: 0 });
    expect(migrateInputs({ depotMode: 'lager' })).toEqual({ depotLager: 1 });
  });
});
