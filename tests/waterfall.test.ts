import { describe, expect, it } from 'vitest';
import { DEFAULTS, run } from '../src/engine';
import { waterfall } from '../src/ui/waterfall';

describe('waterfall', () => {
  const I = { ...DEFAULTS, startDate: '2026-12-06' };
  const R = run(I);
  for (const real of [true, false]) {
    it(`steps add up to the end figure (${real ? 'real' : 'nominal'})`, () => {
      const W = waterfall(R, real, I.retireAge);
      const sum = W.filter(s => !s.total).reduce((s, x) => s + x.value, W[0].value);
      expect(sum).toBeCloseTo(W.at(-1)!.value, 4);
      const r = R.years.find(y => y.age === I.retireAge)!;
      expect(W.at(-1)!.value).toBeCloseTo(real ? r.netWorth / r.deflator : r.netWorth, 4);
    });
  }
  it('income is the sum of salary with employer pension, state pension and rent, by hand', () => {
    const W = waterfall(R, false, I.retireAge), k = R.years.findIndex(y => y.age === I.retireAge);
    const inc = R.years.slice(0, k + 1).reduce((s, r) => s + r.gross + r.statePen + r.rentalIncome, 0);
    expect(W[1].value).toBeCloseTo(inc, 4);
    expect(W[0].value).toBe(I.cash + I.ask + I.depot + I.pension);
  });
  it('home prices that only keep up with inflation add nothing in today\'s money', () => {
    const J = { ...I, homes: I.homes.map(h => ({ ...h, appreciation: I.inflation })) };
    const W = waterfall(run(J), true, J.retireAge);
    expect(Math.abs(W[6].value)).toBeLessThan(0.02 * J.homes[0].price);
  });
});
