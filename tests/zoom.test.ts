import { describe, expect, it } from 'vitest';
import { rangeFromIndices, zoomIndices } from '../src/ui/zoom';

// a yearly axis 2027..2036 and a month-end axis: point 0 is today (15.03.2027), then the 1st of each month
const yearly = Array.from({ length: 10 }, (_, k) => 2027 + k);
const monthly = [2027, ...Array.from({ length: 9 * 12 + 9 }, (_, k) => { const m = 4 + k; return 2027 + Math.floor((m - 2) / 12); })];

describe('zoom ranges', () => {
  it('maps years to indices on a yearly axis', () => {
    expect(zoomIndices(yearly, false, { from: 2030, to: 2032 })).toEqual({ startValue: 3, endValue: 5 });
    expect(zoomIndices(yearly, false, null)).toBeNull();
    expect(zoomIndices(yearly, false, { from: 2050, to: 2060 })).toBeNull();
  });
  it('on a month-end axis starts at 1 January and ends at the year\'s last point', () => {
    // point 1 is 01.04.2027 (closes March 2027); 01.01.2028 closes 2027 and is index 10
    expect(monthly[10]).toBe(2027);
    expect(monthly[11]).toBe(2028);
    const z = zoomIndices(monthly, true, { from: 2028, to: 2028 })!;
    expect(z).toEqual({ startValue: 10, endValue: 22 });
    expect(rangeFromIndices(monthly, z.startValue, z.endValue, true)).toEqual({ from: 2028, to: 2028 });
  });
  it('a range covering everything is the whole plan', () => {
    expect(rangeFromIndices(yearly, 0, 9, false)).toBeNull();
    expect(rangeFromIndices(yearly, 2, 4, false)).toEqual({ from: 2029, to: 2031 });
  });
});
