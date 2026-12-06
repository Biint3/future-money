// The compact strip at the top: the header's figures as tiles, and what an edit changed in them.
import { describe, expect, it } from 'vitest';
import { miniChanges, miniItems, trackMini, type MiniFacts, type MiniNums } from '../src/ui/summary';

const f = (o: Partial<MiniFacts> = {}): MiniFacts => ({ atRetire: '3,08 M €', retireAge: 60, retired: false, chance: '100%', endAge: 90, ageNow: 30, fi: 44, million: 44, stop: 40, debtFree: null, hasDebt: false, ...o });
const tile = (x: { label: string; value: string }) => `${x.label} | ${x.value}`;

describe('compact figures', () => {
  it('net worth at retirement, the chance, 1 M€, FI and the earliest stop', () => {
    expect(miniItems(f()).map(tile)).toEqual(['Net worth at 60 | 3,08 M €', 'Lasts to 90 | 100%', '1 M€ at | 44', 'FI at | 44', 'Could stop at | 40']);
  });
  it('leaves out what is not known yet, and says when a milestone is not reached', () => {
    expect(miniItems(f({ chance: null, stop: undefined, fi: null, million: null })).map(tile)).toEqual(['Net worth at 60 | 3,08 M €', '1 M€ | not by 90', 'FI | not by 90']);
  });
  it('work longer or money short; over 1 M€ already; debt-free with a loan', () => {
    expect(miniItems(f({ stop: 63 })).map(tile)).toContain('Work to | 63');
    expect(miniItems(f({ stop: null })).map(tile)).toContain('Runs short | before 90');
    expect(miniItems(f({ million: 30 })).map(tile)).toContain('1 M€ | reached');
    expect(miniItems(f({ hasDebt: true, debtFree: 58 })).map(tile)).toContain('Debt-free at | 58');
  });
});

const n = (o: Partial<MiniNums> = {}): MiniNums => ({ atRetire: 10_000_000, chance: 0.8, million: 45, fi: 50, stop: 48, debtFree: 55, ...o });
const kr = (x: number) => `${Math.round(x / 1000)} k kr`;

describe('what an edit changed', () => {
  it('nothing changed: no chips', () => {
    expect(miniChanges(n(), n(), kr)).toEqual({});
  });
  it('net worth up and the chance down, in points', () => {
    const c = miniChanges(n(), n({ atRetire: 10_250_000, chance: 0.77 }), kr);
    expect(c.atRetire).toEqual({ text: '+250 k kr', better: true });
    expect(c.chance).toEqual({ text: '−3 pts', better: false });
  });
  it('net worth moving less than 0,5% is noise', () => {
    expect(miniChanges(n(), n({ atRetire: 10_040_000 }), kr).atRetire).toBeUndefined();
    expect(miniChanges(n(), n({ atRetire: 10_060_000 }), kr).atRetire).toEqual({ text: '+60 k kr', better: true });
  });
  it('ages: the change in the age, sooner (−) is better; reached and lost', () => {
    const c = miniChanges(n(), n({ million: 43, fi: 51, stop: null, debtFree: null }), kr);
    expect(c.million).toEqual({ text: '−2 yrs', better: true });
    expect(c.fi).toEqual({ text: '+1 yr', better: false });
    expect(c.stop).toEqual({ text: 'runs short', better: false });
    expect(c.debtFree).toEqual({ text: 'not paid off', better: false });
    expect(miniChanges(n({ fi: null }), n(), kr).fi).toEqual({ text: 'reached', better: true });
  });
  it('figures still being worked out are not compared', () => {
    const c = miniChanges(n(), n({ chance: undefined, stop: undefined }), kr);
    expect(c.chance).toBeUndefined();
    expect(c.stop).toBeUndefined();
  });
});

describe('the reference for comparing', () => {
  it('the first figures and a new plan have none; an edit makes the figures before it the reference', () => {
    let t = trackMini({ ref: null, last: null }, 'base|true', 'A', n());
    expect(t.ref).toBeNull();
    t = trackMini(t, 'base|true', 'B', n({ fi: 49 }));
    expect(t.ref?.fi).toBe(50);
    t = trackMini(t, 's1|true', 'C', n());
    expect(t.ref).toBeNull();
  });
  it('the same inputs again (the markets finishing) keep the reference', () => {
    let t = trackMini({ ref: null, last: null }, 'p', 'A', n());
    t = trackMini(t, 'p', 'B', n({ chance: undefined }));
    t = trackMini(t, 'p', 'B', n({ chance: 0.9 }));
    expect(t.ref?.chance).toBe(0.8);
    expect(t.last?.nums.chance).toBe(0.9);
  });
  it('a quick second edit, before the markets finished: the chance known before is kept', () => {
    let t = trackMini({ ref: null, last: null }, 'p', 'A', n({ chance: 0.8 }));
    t = trackMini(t, 'p', 'B', n({ chance: undefined, stop: undefined }));
    t = trackMini(t, 'p', 'C', n({ chance: 0.7 }));
    expect(t.ref?.chance).toBe(0.8);
    expect(t.ref?.stop).toBe(48);
  });
});
