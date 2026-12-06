// The yearly table as CSV: one row per year, values in the display currency and basis.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run } from '../src/engine';
import { makeView } from '../src/ui/format';
import { csvName, tableCsv } from '../src/ui/csv';

const res = run({ ...DEFAULTS, startDate: '2027-01-01', birthDate: '1990-01-01', endAge: 70 });

describe('table CSV', () => {
  it('has a header and one row per year, semicolon-separated whole numbers', () => {
    const lines = tableCsv(res, makeView('DKK', false, 7.46)).trimEnd().split('\r\n');
    expect(lines.length).toBe(1 + res.years.length);
    const head = lines[0].split(';'), row = lines[1].split(';');
    expect(head[0]).toBe('Year (amounts in DKK)');
    expect(head.at(-1)).toBe('Net worth');
    expect(row[0]).toBe('2027');
    expect(row.at(-1)).toBe(String(Math.round(res.years[0].netWorth)));
    expect(lines.slice(1).every(l => l.split(';').length === head.length)).toBe(true);
  });

  it('converts to € and to today\'s money', () => {
    const lines = tableCsv(res, makeView('EUR', true, 7.46)).trimEnd().split('\r\n');
    const last = res.years.at(-1)!;
    expect(lines[0]).toContain("Year (amounts in €, today's money)");
    expect(lines.at(-1)!.split(';').at(-1)).toBe(String(Math.round(last.netWorth / last.deflator / 7.46)));
  });

  it('names the file by date', () => {
    expect(csvName('2026-12-06')).toBe('future-money-table-2026-12-06.csv');
  });
});
