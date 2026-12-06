// Typed dates and stepping in the date fields.
import { describe, expect, it } from 'vitest';
import { dmy, fullYear, monthGrid, parseLooseDate, partAt, stepDate } from '../src/ui/dateText';

const P = (t: string, prev: string | null = null) => parseLooseDate(t, prev, 2026);

describe('typing a date', () => {
  it('dd.mm.yyyy, with other separators, ISO and eight digits', () => {
    expect(P('31.12.2030')).toBe('2030-12-31');
    expect(P('1/3/2030')).toBe('2030-03-01');
    expect(P('1-3-2030')).toBe('2030-03-01');
    expect(P('2030-03-01')).toBe('2030-03-01');
    expect(P('01032030')).toBe('2030-03-01');
  });
  it('two-digit years: up to 30 years ahead this century, else the last', () => {
    expect(P('1.3.30')).toBe('2030-03-01');
    expect(P('15.6.90')).toBe('1990-06-15');
    expect(fullYear(56, 2026)).toBe(2056);
    expect(fullYear(57, 2026)).toBe(1957);
  });
  it('month and year: the 1st of that month', () => {
    expect(P('3.2030')).toBe('2030-03-01');
    expect(P('12/2031')).toBe('2031-12-01');
  });
  it('a year alone keeps the day and month of the date before (29 February to the 28th)', () => {
    expect(P('2035', '2029-06-15')).toBe('2035-06-15');
    expect(P('2029', '2028-02-29')).toBe('2029-02-28');
    expect(P('2035')).toBe('2035-01-01');
  });
  it('not a date', () => {
    expect(P('')).toBeNull();
    expect(P('31.2.2030')).toBeNull();
    expect(P('13.2030')).toBeNull();
    expect(P('soon')).toBeNull();
  });
  it('shows dd.mm.yyyy', () => {
    expect(dmy('2030-03-01')).toBe('01.03.2030');
  });
});

describe('stepping with the arrow keys', () => {
  const lo = '1900-01-01', hi = '2199-12-31';
  it('the part under the caret: day, month, year', () => {
    expect([0, 2, 3, 5, 6, 10].map(partAt)).toEqual(['d', 'd', 'm', 'm', 'y', 'y']);
  });
  it('days roll over months and years', () => {
    expect(stepDate('2030-12-31', 'd', 1, lo, hi)).toBe('2031-01-01');
    expect(stepDate('2030-03-01', 'd', -1, lo, hi)).toBe('2030-02-28');
  });
  it('months and years keep the day where it exists', () => {
    expect(stepDate('2030-01-31', 'm', 1, lo, hi)).toBe('2030-02-28');
    expect(stepDate('2030-12-15', 'm', 1, lo, hi)).toBe('2031-01-15');
    expect(stepDate('2030-01-15', 'm', -1, lo, hi)).toBe('2029-12-15');
    expect(stepDate('2028-02-29', 'y', 1, lo, hi)).toBe('2029-02-28');
    expect(stepDate('2030-06-01', 'y', -10, lo, hi)).toBe('2020-06-01');
  });
  it('stays within the field\'s range', () => {
    expect(stepDate('2030-06-01', 'y', 1, lo, '2030-12-31')).toBe('2030-12-31');
    expect(stepDate('2030-06-01', 'm', -7, '2030-01-01', hi)).toBe('2030-01-01');
  });
});

describe('the calendar month', () => {
  it('Monday first: March 2030 starts on a Friday and has 31 days', () => {
    const g = monthGrid(2030, 3);
    expect(g[0]).toEqual([null, null, null, null, '2030-03-01', '2030-03-02', '2030-03-03']);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every(w => w.length === 7)).toBe(true);
    expect(g.at(-1)![0]).toBe('2030-03-25');
  });
  it('February 2027 starts on a Monday: four full weeks', () => {
    expect(monthGrid(2027, 2)).toHaveLength(4);
  });
});

describe('typing on a phone keypad', () => {
  it('a comma separates too (the decimal keypad)', () => {
    expect(parseLooseDate('1,3,2030', null, 2026)).toBe('2030-03-01');
    expect(parseLooseDate('3,2030', null, 2026)).toBe('2030-03-01');
  });
});
