import { describe, it, expect } from 'vitest';
import { run, ageOn, birthday, dayOf, isoOf, yearsBetween, EXAMPLE_DEFAULTS, HOME_DEFAULTS, DK_2026 as R, type Home, type Inputs } from '../src/engine';

// Quiet baseline: retired, no income or spending, no inflation, no cash interest. One plan year (2027).
const BASE: Inputs = {
  ...EXAMPLE_DEFAULTS,
  startDate: '2027-01-01', birthDate: '1967-01-01', retireAge: 60, endAge: 60,
  salary: 0, pensionOwn: 0, pensionEmployer: 0, living: 0, yearly: 0, rent: 0, invest: 0, sweep: false,
  cash: 1_000_000, ask: 0, depot: 0, pension: 0, statePension: 0, payoutAge: 100, statePensionAge: 100,
  inflation: 0, cashRate: 0, thresholdIndex: 0, kommune: 0.2339, kirke: 0, homes: [],
};
const H = (over: Partial<Home>): Home => ({
  ...HOME_DEFAULTS, ownedNow: true, price: 2_000_000, appreciation: 0, ownerCosts: 0, utilities: 0,
  maintenance: 0, grundPromille: 0, otherClosing: 0, mortgageDebt: 0, bankDebt: 0, sellCostPct: 0, ...over,
});
const go = (over: Partial<Inputs>, opts = {}) => run({ ...BASE, ...over }, opts);
const evs = (value: number) => R.evsLow * R.assessFactor * value;

describe('calendar helpers', () => {
  it('reads ISO dates and refuses impossible ones', () => {
    expect(isoOf(dayOf('2028-02-29'))).toBe('2028-02-29');
    expect(dayOf('2027-02-29')).toBeNaN();
    expect(dayOf('5.12.2026')).toBeNaN();
  });
  it('counts birthdays and ages, with 29 February falling on 1 March', () => {
    expect(isoOf(birthday(dayOf('1996-02-29'), 30))).toBe('2026-03-01');
    expect(ageOn(dayOf('1996-07-01'), dayOf('2026-06-30'))).toBe(29);
    expect(ageOn(dayOf('1996-07-01'), dayOf('2026-07-01'))).toBe(30);
  });
  it('measures time with each calendar month as a twelfth of a year, split by its days', () => {
    expect(yearsBetween(dayOf('2027-01-01'), dayOf('2027-07-01'))).toBe(0.5);
    expect(yearsBetween(dayOf('2027-03-16'), dayOf('2027-04-01')) * 12).toBeCloseTo(16 / 31, 12);
    expect(yearsBetween(dayOf('2027-02-15'), dayOf('2027-03-15')) * 12).toBeCloseTo(1 + 14 / 31 - 14 / 28, 10);
  });
});

describe('starting on any day', () => {
  it('prorates the first month by its days', () => {
    // 1,000,000 kr at 3%: 16 of March's 31 days, then April–December
    const r = go({ startDate: '2027-03-16', cashRate: 0.03 }).years;
    expect(r).toHaveLength(1);
    expect(r[0].months).toBeCloseTo(9 + 16 / 31, 12);
    // capital income ≈ 23,000 kr a year is under the personfradrag: no tax
    expect(r[0].cash).toBeCloseTo(1_000_000 * (1 + 0.03 / 12 * 16 / 31) * (1 + 0.03 / 12) ** 9, 4);
  });
  it('taxes a short first year as if its income ran all year, cut to the months covered', () => {
    // 400,000 kr salary from 1 July: tax = ½ × the tax on 400,000 kr a year
    const r = go({ startDate: '2027-07-01', birthDate: '1987-01-01', retireAge: 65, endAge: 41, salary: 400_000, salaryGrowth: 0 }).years;
    const am = R.am * 400_000, pi = 400_000 - am;
    const ligning = Math.min(R.bfPct * 400_000, R.bfMax) + Math.min(R.jobPct * Math.max(0, 400_000 - R.jobFloor), R.jobMax);
    const yearTax = am + 0.2339 * (pi - ligning - R.personfradrag) + R.bund * (pi - R.personfradrag); // under the mellemskat threshold
    expect(r[0].salary).toBeCloseTo(200_000, 6);
    expect(r[0].incomeTax).toBeCloseTo(yearTax / 2, 4);
    expect(r[0].cash).toBeCloseTo(1_000_000 + 200_000 - yearTax / 2, 4);
    expect(r[1].incomeTax).toBeCloseTo(yearTax, 4); // 2028 is a whole year
  });
});

describe('dated events', () => {
  it('sells on the sale date: rent from that day, property tax until it', () => {
    const res = go({ rent: 9000, homes: [H({ sell: true, sellDate: '2027-07-01' })] });
    const r = res.years[0];
    expect(r.rentPaid).toBeCloseTo(9000 * 6, 6);
    expect(r.propTax).toBeCloseTo(evs(2_000_000) / 2, 6); // 4,080 kr: half of 8,160
    expect(r.saleNet).toBe(2_000_000);
    expect(r.cash).toBeCloseTo(1_000_000 - 54_000 - 4080 + 2_000_000, 6);
    expect(res.events.map(({ amounts: _a, ...e }) => e)).toEqual([{ date: '2027-07-01', age: 60.5, kind: 'sell', name: 'Home 1' }]);
  });
  it('buys on the purchase date at the price grown to that day', () => {
    const home = H({ ownedNow: false, buyDate: '2027-03-16', appreciation: 0.03, downPct: 0.2, mortgagePct: 0.8, mortgageRate: 0.04, bidrag: 0 });
    const r = go({ rent: 9000, homes: [home] }).years[0];
    const t = (2 + 15 / 31) / 12;                // 1 January → 16 March: January, February and 15 of March's 31 days
    const P = 2_000_000 * 1.03 ** t;
    expect(r.homes[0].purchasePrice).toBeCloseTo(P, 4);
    expect(r.rentPaid).toBeCloseTo(9000 * 12 * t, 6);
    expect(r.homes[0].liquidBefore).toBeCloseTo(1_000_000 - 9000 * 12 * t, 6);
  });
  it('charges interest from the purchase day', () => {
    // loan 1,600,000 kr at 4% from 16 March: 16/31 of a month, then 9 whole months, on a falling balance
    const L = 1_600_000, home = H({ ownedNow: false, buyDate: '2027-03-16', price: 2_000_000, downPct: 0.2, mortgagePct: 0.8, mortgageRate: 0.04, bidrag: 0, mortgageTerm: 30 });
    const r = go({ homes: [home] }).years[0];
    const i = 0.04 / 12, pay = 1_600_000 * i / (1 - (1 + i) ** -360);
    let bal = L, int = 0;
    const piece = (fm: number) => { const full = bal * i; int += full * fm; bal -= (pay - full) * fm; };
    piece(16 / 31); for (let m = 0; m < 9; m++) piece(1);
    expect(r.homes[0].interest).toBeCloseTo(int, 4);
    expect(r.mortgage).toBeCloseTo(bal, 4);
  });
  it('retires on the birthday', () => {
    const r = go({ birthDate: '1967-07-01', retireAge: 60, endAge: 61, salary: 400_000 }).years;
    expect(r[0].salary).toBeCloseTo(200_000, 6);
    expect(r[1].salary).toBe(0);
  });
});

describe('month-end points', () => {
  it('start with today’s balances and end with the last year-end', () => {
    const res = go({ cashRate: 0.02 }, { points: true });
    expect(res.points).toHaveLength(13); // the start, then 12 month ends
    expect(res.points[0]).toMatchObject({ date: '2027-01-01', age: 60, cash: 1_000_000, netWorth: 1_000_000 });
    expect(res.points.at(-1)!.date).toBe('2028-01-01');
    expect(res.points.at(-1)!.netWorth).toBeCloseTo(res.years[0].netWorth, 6);
    expect(run(BASE).points).toEqual([]);
  });
});

describe('events on the start day and in the middle of a month', () => {
  it('buys on a mid-month start date and sells mid-month later', () => {
    const home = H({ ownedNow: false, buyDate: '2027-03-16', sell: true, sellDate: '2027-09-20', downPct: 1, mortgagePct: 0 });
    const res = go({ startDate: '2027-03-16', homes: [home] });
    expect(res.events.map(e => [e.date, e.kind])).toEqual([['2027-03-16', 'buy'], ['2027-09-20', 'sell']]);
    expect(res.years[0].homes[0].months).toBeCloseTo(16 / 31 + 5 + 19 / 30, 12); // 16 March – 19 September
  });
});
