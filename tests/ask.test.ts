// The ASK (aktiesparekonto) pays 17 % on each year's gain from the account itself.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], startDate: '2027-01-01', birthDate: '1987-01-01', retireAge: 40, endAge: 90,
  salary: 0, statePension: 0, inflation: 0, thresholdIndex: 0, cashRate: 0, cash: 0, depot: 0, pension: 0,
  taxSystem: 'dk', eqVol: 0, penVol: 0, invest: 0, sweep: false, ...over,
});

describe('ASK emptied during the year', () => {
  it('its tax on the year\'s gain is paid from cash, and the account never goes below zero', () => {
    // retired, living on an ASK of 200.000 kr growing 10 % a year: it runs out within a few years
    const rows = run(base({ ask: 200_000, eqReturn: 0.1, living: 15_000, yearly: 0, cash: 0, rent: 0 })).years;
    expect(rows.every(r => r.ask >= 0)).toBe(true);
    const out = rows.findIndex(r => r.ask === 0);
    expect(out).toBeGreaterThan(0);
    // the year it ran out still paid 17 % on that year's gain
    expect(rows[out].askTax).toBeGreaterThan(0);
  });
});
