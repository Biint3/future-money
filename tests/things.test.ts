// Things you own: each value follows its rule from today's, counts in net worth and nowhere else. Expected values
// worked out by hand from the rules (docs/ASSUMPTIONS.md, Kontoro's "Things you own").
import { describe, expect, it } from 'vitest';
import { EXAMPLE_DEFAULTS, THING_DEFAULTS, dayOf, migrateInputs, run, thingValue, type Inputs, type Thing } from '../src/engine';
import { sanitizeInputs, sanitizeThing } from '../src/ui/schema';
import { applyScenario, diffInputs } from '../src/ui/scenarios';
import { tableCsv } from '../src/ui/csv';
import { makeView } from '../src/ui/format';
import { summaryRows } from '../src/ui/printSummary';
import { balancesToday, checkInNetWorth, sanitizeTrack } from '../src/ui/tracking';

const BASE: Inputs = { ...EXAMPLE_DEFAULTS, startDate: '2027-01-01', homes: [], things: [] };
const thing = (o: Partial<Thing>): Thing => ({ ...THING_DEFAULTS, value: 100_000, ...o });
const go = (things: Thing[], over: Partial<Inputs> = {}) => run({ ...BASE, ...over, things }, { points: true });

describe('the value rules', () => {
  const s = dayOf('2027-01-01');
  it('keeps its value', () => {
    expect(thingValue(thing({ rule: 'fixed' }), s, 7)).toBe(100_000);
  });
  it('loses a share a year, never below its floor', () => {
    const t = thing({ rule: 'declining', perYear: 0.2, floor: 50_000 });
    expect(thingValue(t, s, 1)).toBeCloseTo(80_000, 6);
    expect(thingValue(t, s, 2)).toBeCloseTo(64_000, 6);
    expect(thingValue(t, s, 3)).toBeCloseTo(51_200, 6);
    expect(thingValue(t, s, 4)).toBe(50_000); // 40.960 is below the floor
    // half a year at 19% a year: 100.000 × 0,81^0,5 = 90.000
    expect(thingValue(thing({ rule: 'declining', perYear: 0.19 }), s, 0.5)).toBeCloseTo(90_000, 6);
  });
  it('a floor above today\'s value does not raise it', () => {
    expect(thingValue(thing({ rule: 'declining', perYear: 0.1, floor: 150_000 }), s, 3)).toBe(100_000);
  });
  it('falls evenly to its end value by the date, then stays', () => {
    const t = thing({ rule: 'straight', residual: 20_000, until: '2031-01-01' }); // 4 years: 20.000 a year
    expect(thingValue(t, s, 1)).toBeCloseTo(80_000, 6);
    expect(thingValue(t, s, 2.5)).toBeCloseTo(50_000, 6);
    expect(thingValue(t, s, 4)).toBeCloseTo(20_000, 6);
    expect(thingValue(t, s, 9)).toBe(20_000);
    // the date already past: at its end value; an end value above today's: keeps today's
    expect(thingValue(thing({ rule: 'straight', residual: 20_000, until: '2026-01-01' }), s, 1)).toBe(20_000);
    expect(thingValue(thing({ rule: 'straight', residual: 150_000, until: '2031-01-01' }), s, 1)).toBe(100_000);
  });
  it('gains a share a year', () => {
    expect(thingValue(thing({ rule: 'growing', perYear: 0.05 }), s, 2)).toBeCloseTo(110_250, 6);
  });
});

describe('things in the plan', () => {
  it('count in net worth at their value on 31 December, and nowhere else', () => {
    const none = go([]), r = go([thing({ rule: 'declining', perYear: 0.2, floor: 0 }), thing({ name: 'Watch', value: 50_000, rule: 'fixed' })]);
    // 2027: 80.000 + 50.000; 2028: 64.000 + 50.000
    expect(r.years[0].things).toBeCloseTo(130_000, 6);
    expect(r.years[1].things).toBeCloseTo(114_000, 6);
    r.years.forEach((y, i) => {
      const n = none.years[i];
      expect(y.netWorth - n.netWorth).toBeCloseTo(y.things, 4);
      expect([y.cash, y.ask, y.depot, y.pension, y.liquid, y.incomeTax, y.wealthTax]).toEqual([n.cash, n.ask, n.depot, n.pension, n.liquid, n.incomeTax, n.wealthTax]);
    });
    // month-end points too: today at today's value, a year on at 80%
    expect(r.points[0].things).toBe(150_000);
    expect(r.points[12].things).toBeCloseTo(130_000, 6);
    expect(r.points[12].netWorth - none.points[12].netWorth).toBeCloseTo(130_000, 4);
  });
  it('a plan starting mid-year counts the months since today', () => {
    const r = go([thing({ rule: 'declining', perYear: 0.19 })], { startDate: '2027-07-01' });
    expect(r.years[0].things).toBeCloseTo(90_000, 6);
  });
  it('take no market shocks', () => {
    const t = [thing({ rule: 'growing', perYear: 0.03 })];
    const a = run({ ...BASE, things: t }), b = run({ ...BASE, things: t }, { seed: 7 });
    expect(b.years.map(y => y.things)).toEqual(a.years.map(y => y.things));
  });
});

describe('saved inputs and scenarios', () => {
  it('older saves load with no things', () => {
    expect(migrateInputs({ homes: [] }).things).toEqual([]);
    expect(sanitizeInputs({ ...BASE, things: undefined }).things).toEqual([]);
  });
  it('each thing is checked; ids are kept (Kontoro\'s too) or filled in', () => {
    const kontoroId = 'acc:2f9c 1b';
    const I = sanitizeInputs({ ...BASE, things: [
      { id: kontoroId, name: '  Car ', value: 120_000, rule: 'declining', perYear: 0.15, floor: 10_000, until: '2030-01-01', residual: 0 },
      { name: 'Sofa', value: -5, rule: 'melting', perYear: 3 },
      'nonsense',
    ] });
    expect(I.things[0]).toEqual({ id: kontoroId, name: 'Car', value: 120_000, rule: 'declining', perYear: 0.15, floor: 10_000, until: '2030-01-01', residual: 0 });
    expect(I.things[1]).toMatchObject({ id: 't1', name: 'Sofa', value: THING_DEFAULTS.value, rule: 'fixed', perYear: THING_DEFAULTS.perYear });
    expect(I.things[2]).toMatchObject({ id: 't2', name: THING_DEFAULTS.name });
    expect(sanitizeThing({ id: 'x'.repeat(101) }).id).toBeUndefined();
  });
  it('are today\'s, the same in every scenario', () => {
    const base = sanitizeInputs({ ...BASE, things: [thing({ id: 't1' })] });
    const edited = { ...base, retireAge: 60, things: [] };
    const ch = diffInputs(base, edited);
    expect(ch).toEqual({ retireAge: 60 });
    expect(applyScenario(base, { id: 's', name: 'S', changes: { things: [] } }).things).toEqual(base.things);
  });
});

describe('things in the table, the summary and check-ins', () => {
  it('the CSV has a column for them, the printed summary a line each', () => {
    const r = go([thing({ name: 'Car', rule: 'declining', perYear: 0.2, floor: 10_000 })]);
    const [head, first] = tableCsv(r, makeView('DKK', false, 7.46)).split('\r\n');
    const col = head.split(';').indexOf('Things you own');
    expect(col).toBeGreaterThan(0);
    expect(first.split(';')[col]).toBe('80000');
    expect(new Map(summaryRows(r.inputs, 'DKK')).get('Car')).toBe('100.000 kr today, loses 20% a year, at least 10.000 kr');
  });
  it('a check-in counts them; one saved before they were counted has none', () => {
    const t = sanitizeTrack({ checkins: [{ id: 'a', date: '2026-01-31', cash: 1, ask: 0, depot: 0, pension: 0, home: 0, debt: 0, note: '' }] }, x => sanitizeInputs(x));
    expect(t.checkins[0].things).toBe(0);
    expect(checkInNetWorth({ ...t.checkins[0], things: 500 })).toBe(501);
    expect(balancesToday({ ...BASE, things: [thing({}), thing({ value: 20_000 })] }).things).toBe(120_000);
  });
});
