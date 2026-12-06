import { describe, expect, it } from 'vitest';
import { DEFAULTS, HOME_DEFAULTS, milestones, run, type Home, type Inputs } from '../src/engine';
import { fmtMoney } from '../src/ui/format';
import { FIELD_BY_KEY } from '../src/ui/schema';
import { changeLines, kpiDeltas, netWorthAt, valueText } from '../src/ui/scenarioText';
import type { Scenario } from '../src/ui/scenarios';

const owned: Home = { ...HOME_DEFAULTS, id: 'h1', name: 'Flat', ownedNow: true, price: 3_000_000, mortgageDebt: 2_000_000, bankDebt: 0 };
const later: Home = { ...HOME_DEFAULTS, id: 'h2', name: 'House', ownedNow: false, price: 6_000_000, buyDate: '2030-06-01' };
const base = (): Inputs => ({
  ...DEFAULTS, startDate: '2026-12-06', birthDate: '1990-03-01', eurDkk: 7.5, retireAge: 65, living: 20_000,
  homes: [owned, later], children: ['2028-01-01'], career: [],
});
const scen = (changes: Scenario['changes']): Scenario => ({ id: 's1', name: 'Try', changes });
const f = (k: string) => FIELD_BY_KEY.get(k)!;

describe('values as the form shows them', () => {
  it('money with dot thousands in the chosen currency, percent with a comma, dates day first', () => {
    expect(valueText(f('living'), 6_000_000, 'DKK', 7.5)).toBe('6.000.000 kr');
    expect(valueText(f('living'), 6_045_000, 'EUR', 7.5)).toBe('806.000 €');
    expect(valueText(f('eqReturn'), 0.035, 'EUR', 7.5)).toBe('3,5%');
    expect(valueText(f('retireAge'), 60, 'EUR', 7.5)).toBe('60');
    expect(valueText(f('birthDate'), '2028-01-01', 'EUR', 7.5)).toBe('01.01.2028');
  });
});

describe('what a scenario changes, line by line', () => {
  it('plain inputs, item fields, added and removed items and children, each with its way back', () => {
    const extra: Home = { ...later, id: 'h3', name: 'Cabin', price: 1_000_000 };
    const s = scen({
      retireAge: 60, living: 22_500,
      homes: { edit: { h2: { price: 7_500_000 } }, add: [extra] },
      children: { add: ['2031-05-01'], remove: ['2028-01-01'] },
    });
    const L = changeLines(base(), s, 'EUR');
    expect(L.map(l => l.text)).toEqual([
      'Stop working (retire) at age: 65 → 60',
      'Living costs per month (excl. housing): 2.667 € → 3.000 €',
      "House, price (today's money): 800.000 € → 1.000.000 €",
      'Cabin: added',
      'Child born 01.05.2031: added',
      'Child born 01.01.2028: removed',
    ]);
    expect(L[0].revert).toEqual({ kind: 'input', key: 'retireAge' });
    expect(L[2].revert).toEqual({ kind: 'item', list: 'homes', id: 'h2', field: 'price' });
    expect(L[3].revert).toEqual({ kind: 'item', list: 'homes', id: 'h3' });
    expect(L[5].revert).toEqual({ kind: 'child', date: '2028-01-01' });
  });

  it('a removed baseline home is one line', () => {
    expect(changeLines(base(), scen({ homes: { remove: ['h2'] } }), 'DKK').map(l => l.text)).toEqual(['House: removed']);
  });

  it('today is not a change: balances a scenario cannot change are left out', () => {
    expect(changeLines(base(), scen({ cash: 1 }), 'DKK')).toEqual([]);
  });
});

describe('key figures against the baseline', () => {
  const money = (dkk: number) => fmtMoney(dkk, 'EUR', 7.5);
  const both = (B: Inputs, S: Inputs, real = true) => {
    const rb = run(B), rs = run(S);
    return { d: kpiDeltas({ res: rs, ms: milestones(rs, real) }, { res: rb, ms: milestones(rb, real) }, real, money), rb, rs };
  };

  it('the same plan: net worth says so; the same ages say nothing; the chance only once both are simulated', () => {
    const { d } = both(base(), base());
    expect(d.map(x => x?.text ?? null)).toEqual(['Same as baseline', null, null, null, null]);
  });

  it('the chance in whole percentage points, as shown', () => {
    const rb = run(base()), ms = milestones(rb, true), one = (c: number, b: number) => kpiDeltas({ res: rb, ms }, { res: rb, ms }, true, money, { cur: c, base: b })[1];
    expect(one(0.02, 0.93)).toEqual({ text: '▼ 91 points lower than the baseline', better: false });
    expect(one(0.88, 0.866)).toEqual({ text: '▲ 1 point higher than the baseline', better: true });
    expect(one(0.871, 0.866)).toEqual({ text: 'Same as baseline', better: null }); // both show 87%
  });

  it('net worth is compared at this plan’s retirement age, in the basis shown', () => {
    const S = { ...base(), retireAge: 60 };
    const { d, rb, rs } = both(base(), S);
    const diff = milestones(rs, true).atRetire - netWorthAt(rb, 60, true);
    expect(diff).not.toBe(0);
    expect(d[0]!.text).toBe(`${diff > 0 ? '▲' : '▼'} ${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than the baseline at 60`);
    expect(d[0]!.better).toBe(diff > 0);
  });

  it('ages: earlier is better, counted in years', () => {
    const B = base(), rb = run(B), ms = milestones(rb, true);
    const shift = (fi: number | null) => ({ ...ms, fiAge: fi });
    const one = (fiS: number | null, fiB: number | null) => kpiDeltas({ res: rb, ms: shift(fiS) }, { res: rb, ms: shift(fiB) }, true, money)[2];
    expect(one(50, 52)).toEqual({ text: '▲ 2 years earlier than baseline', better: true });
    expect(one(53, 52)).toEqual({ text: '▼ 1 year later than baseline', better: false });
    expect(one(null, 52)).toEqual({ text: '▼ Not reached; the baseline at 52', better: false });
    expect(one(52, null)).toEqual({ text: '▲ Reached at 52; the baseline: not reached', better: true });
  });
});
