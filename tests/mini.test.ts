// The compact strip at the top: the header's figures, short.
import { describe, expect, it } from 'vitest';
import { miniItems, type MiniFacts } from '../src/ui/summary';

const f = (o: Partial<MiniFacts> = {}): MiniFacts => ({ atRetire: '3,08 M €', retireAge: 60, retired: false, chance: '100%', endAge: 90, ageNow: 30, fi: 44, million: 44, stop: 40, debtFree: null, hasDebt: false, ...o });

describe('compact figures', () => {
  it('net worth at retirement, the chance, 1 M€, FI and the earliest stop', () => {
    expect(miniItems(f())).toEqual(['<b>3,08 M €</b> at 60', '<b>100%</b> lasts to 90', '1 M€ at <b>44</b>', 'FI at <b>44</b>', 'Could stop at <b>40</b>']);
  });
  it('leaves out what is not known yet, and says when a milestone is not reached', () => {
    const x = miniItems(f({ chance: null, stop: undefined, fi: null, million: null }));
    expect(x).toEqual(['<b>3,08 M €</b> at 60', '1 M€ <b>not by 90</b>', 'FI <b>not by 90</b>']);
  });
  it('work longer or money short; over 1 M€ already; debt-free with a loan', () => {
    expect(miniItems(f({ stop: 63 }))).toContain('Work to <b>63</b>');
    expect(miniItems(f({ stop: null }))).toContain('<b>Runs short</b> before 90');
    expect(miniItems(f({ million: 30 }))).toContain('<b>Over 1 M€</b>');
    expect(miniItems(f({ hasDebt: true, debtFree: 58 }))).toContain('Debt-free at <b>58</b>');
  });
});
