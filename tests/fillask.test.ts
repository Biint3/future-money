// Moving the investment account into the ASK while it has room (Denmark), each 1 January and today.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';

// no returns, nothing invested monthly, plenty of income: balances only move by the transfer
const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, taxSystem: 'dk', startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 70,
  homes: [], career: [], partnerCareer: [], children: [], partner: false,
  salary: 900_000, living: 5_000, yearly: 0, rent: 5_000, invest: 0, sweep: false,
  cash: 200_000, ask: 100_000, depot: 300_000, pension: 0, eqReturn: 0, eqVol: 0, penReturn: 0, cashRate: 0, inflation: 0,
  fillAsk: true, ...over,
});
const yr = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;

describe('fill the ASK from the investment account', () => {
  it('2027: the cap is on the value (257.300 kr), so 157.300 kr moves in today', () => {
    const r = yr(base(), 2027);
    expect(r.ask).toBeCloseTo(257_300, 0);
    expect(r.depot).toBeCloseTo(142_700, 0);
  });
  it('2028: the cap is on net deposits (334.300 kr): 334.300 − 257.300 = 77.000 kr more', () => {
    const r = yr(base(), 2028);
    expect(r.ask).toBeCloseTo(334_300, 0);
    expect(r.depot).toBeCloseTo(65_700, 0);
  });
  it('off: nothing moves; and nothing moves outside Denmark', () => {
    expect(yr(base({ fillAsk: false }), 2027).ask).toBeCloseTo(100_000, 0);
    expect(yr(base({ taxSystem: 'flat' }), 2027).depot).toBeCloseTo(300_000, 0);
  });
  it('total wealth is the same at once: a sale with no gain costs no tax', () => {
    const on = yr(base(), 2027), off = yr(base({ fillAsk: false }), 2027);
    expect(on.ask + on.depot).toBeCloseTo(off.ask + off.depot, 0);
    expect(on.shareTax).toBeCloseTo(off.shareTax, 0);
  });
});

describe('over a lifetime', () => {
  // spare cash invested (it would otherwise sit at 0% while the investment account's tax is paid from it)
  it('with returns, filling the ASK pays less tax on gains and ends with more', () => {
    const I = base({ eqReturn: 0.07, depotLager: 1, sweep: true, salary: 450_000, depot: 600_000 }), on = run(I), off = run({ ...I, fillAsk: false });
    const tax = (R: typeof on) => R.years.reduce((t, r) => t + r.shareTax + r.askTax, 0);
    expect(tax(on)).toBeLessThan(tax(off));
    expect(on.years.at(-1)!.netWorth).toBeGreaterThan(off.years.at(-1)!.netWorth);
  });
});
