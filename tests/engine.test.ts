import { describe, it, expect } from 'vitest';
import { run, milestones, annuity, getTaxSystem, EXAMPLE_DEFAULTS, DK_2026 } from '../src/engine';
import { CAREER_DEFAULTS } from '../src/engine';

const DK = getTaxSystem({ ...EXAMPLE_DEFAULTS, taxSystem: 'dk' });
const ctx = (over: Partial<Parameters<typeof DK.incomeTax>[0]> = {}) => ({
  salary: 0, pensionContrib: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: 0.2339, kirke: 0, f: 1, ...over,
});

describe('Danish income tax 2026', () => {
  it('charges 8% AM-bidrag on salary', () => {
    expect(DK.incomeTax(ctx({ salary: 500000 })).am).toBeCloseTo(40000, 6);
  });
  it('pays nothing below the personal allowance (no salary)', () => {
    expect(DK.incomeTax(ctx({ statePension: 50000 })).total).toBe(0);
  });
  it('adds mellemskat only above the threshold', () => {
    const at = DK_2026.mellemGr / (1 - DK_2026.am);
    const below = DK.incomeTax(ctx({ salary: at - 10000 }));
    const above = DK.incomeTax(ctx({ salary: at + 10000 }));
    const marginal = (above.state - below.state) / 20000;
    // bund 12.01% + ~half the band at 7.5% mellemskat, on income after AM
    expect(marginal).toBeGreaterThan(DK_2026.bund * 0.92);
    expect(marginal).toBeLessThan((DK_2026.bund + DK_2026.mellem) * 0.92);
  });
  it('gives the extra 8% relief on negative capital income up to 50,000 kr', () => {
    const a = DK.incomeTax(ctx({ salary: 600000, nki: 0 }));
    const b = DK.incomeTax(ctx({ salary: 600000, nki: -50000 }));
    expect(a.total - b.total).toBeCloseTo(50000 * (0.2339 + 0.08), 0);
  });
  it('gives spouses the extra 8% on up to 100,000 kr of their pooled negative capital income', () => {
    const a = DK.incomeTax(ctx({ salary: 600000, nki: -50000 }));
    const one = DK.incomeTax(ctx({ salary: 600000, nki: -150000 }));
    const two = DK.incomeTax({ ...ctx({ salary: 600000, nki: -150000 }), spouses: true });
    // the next 100,000 kr: kommune only alone; kommune + 8% on half of it married
    expect(a.total - one.total).toBeCloseTo(100000 * 0.2339, 0);
    expect(a.total - two.total).toBeCloseTo(100000 * 0.2339 + 50000 * 0.08, 0);
  });
  it('taxes share income 27/42 around the progression limit', () => {
    expect(DK.shareIncomeTax(DK_2026.aktieGr, 1)).toBeCloseTo(DK_2026.aktieGr * 0.27, 6);
    expect(DK.shareIncomeTax(DK_2026.aktieGr + 1000, 1)).toBeCloseTo(DK_2026.aktieGr * 0.27 + 420, 6);
  });
  it('follows the ASK cap schedule', () => {
    expect(DK.wrapperCap(2027, 1)).toEqual({ cap: 257300, basis: 'value' });
    expect(DK.wrapperCap(2028, 1)).toEqual({ cap: 334300, basis: 'deposits' });
    expect(DK.wrapperCap(2029, 1).cap).toBe(514600);
  });
});

describe('mortgage maths', () => {
  it('annuity matches the closed form', () => {
    expect(annuity(1_000_000, 0.04, 360)).toBeCloseTo(4774.15, 1);
  });
});

describe('projection', () => {
  const res = run({});
  it('covers start age to end age', () => {
    expect(res.years[0].age).toBe(30); // born 1 January 1997, plan starts 1 January 2027
    expect(res.years.at(-1)!.age).toBe(EXAMPLE_DEFAULTS.endAge);
  });
  it('net worth adds up', () => {
    for (const r of res.years) expect(r.netWorth).toBeCloseTo(r.cash + r.ask + r.depot + r.pension + r.home - r.mortgage - r.bankLoan, 4);
  });
  it('pays off the mortgage by the end of its term', () => {
    const h = EXAMPLE_DEFAULTS.homes[0];
    const end = res.years.find(r => r.year === +h.buyDate.slice(0, 4) + h.mortgageTerm);
    expect(end!.mortgage).toBeLessThan(1);
  });
  it('is deterministic without a seed and varies with one', () => {
    expect(run({}).years.at(-1)!.netWorth).toBe(res.years.at(-1)!.netWorth);
    expect(run({}, { seed: 1 }).years.at(-1)!.netWorth).not.toBe(run({}, { seed: 2 }).years.at(-1)!.netWorth);
  });
  it('reports milestones', () => {
    const m = milestones(res, true);
    expect(m.peak).toBeGreaterThan(0);
    expect(m.debtFree).toBeGreaterThan(30);
  });
  it('flags running out of money when spending is impossible', () => {
    const bad = run({ living: 80000, homes: [] });
    expect(bad.ranOut).not.toBeNull();
    expect(bad.ranOutRetired).not.toBeNull();
  });
  it('tells a cash gap before retirement apart from running out in retirement', () => {
    // no savings and a year without salary next year: overdraft during the break, fine afterwards
    const I = { cash: 0, ask: 0, depot: 0, homes: [], career: [{ ...CAREER_DEFAULTS, from: '2027-03-01', to: '2028-03-01' }] };
    const r = run(I);
    expect(r.gap).not.toBeNull();
    expect(r.gap!.age).toBe(r.ranOut);
    expect(r.gap!.months).toBeGreaterThan(1);
    expect(r.gap!.worst).toBeGreaterThan(0);
    expect(r.ranOutRetired).toBeNull();
    expect(run({ homes: [] }).gap).toBeNull();
  });
});
