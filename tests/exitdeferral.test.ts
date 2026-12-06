// The deferral (henstand) of the Danish exit tax, checked by hand from the rule: a sale of the shares you
// left with repays the tax on their gain when you left, less the tax value of a fall in price since; later
// gains are not taxed; once they are all sold, the rest of the balance lapses (ABL § 39 A; JV C.B.2.14.2.8).
import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, run, type Inputs } from '../src/engine';
import { DK_2026 as R } from '../src/engine/tax/dk/rates-2026';
import { deferOnLeaving, NO_DEFERRAL, repayOnSale } from '../src/engine/tax/dk/exitDeferral';

// left with 1.000.000 kr of shares that had 100.000 kr of gain: 27.000 kr of tax deferred
const left = deferOnLeaving(NO_DEFERRAL, 27_000, 100_000, 1_000_000);

describe('repaying the deferred exit tax', () => {
  it('records the balance, the shares and their gain when you leave', () => {
    expect(left).toEqual({ balance: 27_000, part: 1_000_000, growth: 1, gainRatio: 0.1 });
  });

  it('selling a quarter of the shares repays a quarter of the balance', () => {
    const { repay, next } = repayOnSale(left, 250_000, 1_000_000);
    expect(repay).toBeCloseTo(6_750, 6); // 27.000 × 0,25
    expect(next.balance).toBeCloseTo(20_250, 6);
    expect(next.part).toBeCloseTo(750_000, 6);
  });

  it('new money in the account is sold pro rata too: selling 500.000 of 2.000.000 sells a quarter of the old shares', () => {
    expect(repayOnSale(left, 500_000, 2_000_000).repay).toBeCloseTo(6_750, 6);
  });

  it('a later rise is not taxed: after +20 %, selling everything repays the 27.000 kr, no more', () => {
    const up = { ...left, part: 1_200_000, growth: 1.2 };
    const r = repayOnSale(up, 1_200_000, 1_200_000);
    expect(r.repay).toBeCloseTo(27_000, 6);
    expect(r.next).toEqual(NO_DEFERRAL);
  });

  it('a later fall reduces it: after −5 % the gain taxed is 100.000 − 50.000, half the balance; the rest lapses', () => {
    const down = { ...left, part: 950_000, growth: 0.95 };
    const r = repayOnSale(down, 950_000, 950_000);
    expect(r.repay).toBeCloseTo(13_500, 6);
    expect(r.next.balance).toBe(0);
  });

  it('a fall larger than the gain (−15 %) repays nothing', () => {
    expect(repayOnSale({ ...left, part: 850_000, growth: 0.85 }, 850_000, 850_000).repay).toBe(0);
  });
});

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], children: [], startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 80,
  inflation: 0, thresholdIndex: 0, taxSystem: 'dk', cash: 2_000_000, ask: 0, depot: 1_000_000, invest: 0, sweep: false,
  eqReturn: 0.1, eqVol: 0, depotMode: 'realisation', exitDefer: true,
  career: [{ ...CAREER_DEFAULTS, kind: 'move', name: 'Move', from: '2027-07-01', to: '2027-07-01', country: 'flat' }], ...over,
});

describe('the deferral in a plan', () => {
  it('nothing is paid on leaving; the balance is the exit tax and stays while nothing is sold', () => {
    const gain = 1_000_000 * (Math.sqrt(1.1) - 1); // half a year at 10 %, under the 27 % threshold
    const res = run(base()), e = res.events.find(x => x.kind === 'move')!;
    expect(e.amounts!.exitTax).toBeCloseTo(R.aktiePct1 * gain, 4);
    expect(e.amounts!.deferred).toBeCloseTo(R.aktiePct1 * gain, 4);
    expect(res.years[0].exitTax).toBe(0);
    expect(res.years[0].exitDeferred).toBeCloseTo(R.aktiePct1 * gain, 4);
    // paying at once instead: the same tax, in the year
    const now = run(base({ exitDefer: false }));
    expect(now.years[0].exitTax).toBeCloseTo(R.aktiePct1 * gain, 4);
    expect(now.years[0].exitDeferred).toBe(0);
  });

  it('living off the account repays it all as the shares are sold (prices only rose), and nothing is left owed', () => {
    // no cash or salary: retired at once, so the investment account pays the living costs until it runs out
    const res = run(base({ cash: 0, retireAge: 37, salary: 0, statePension: 0, pension: 0, living: 60_000 }));
    const deferred = res.events.find(x => x.kind === 'move')!.amounts!.deferred;
    expect(deferred).toBeGreaterThan(0);
    const repaid = res.years.reduce((t, y) => t + y.exitTax, 0);
    expect(repaid).toBeCloseTo(deferred, 2);
    expect(res.years.at(-1)!.exitDeferred).toBe(0);
  });
});
