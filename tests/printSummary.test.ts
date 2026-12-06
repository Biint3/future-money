import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, HOME_DEFAULTS, type Inputs } from '../src/engine';
import { summaryHtml, summaryRows } from '../src/ui/printSummary';

const I: Inputs = { ...DEFAULTS, startDate: '2026-12-06', birthDate: '1990-03-01', taxSystem: 'dk', salary: 600_000, eurDkk: 7.46, goal: 0, goalAge: 0,
  homes: [{ ...HOME_DEFAULTS, name: 'Flat', ownedNow: false, buyDate: '2028-06-01', price: 3_000_000, sell: false }],
  career: [{ ...CAREER_DEFAULTS, kind: 'break', name: 'Sabbatical', from: '2030-01-01', to: '2030-07-01' }], children: ['2029-05-01'], partner: false };

describe('the printed summary', () => {
  const rows = summaryRows(I, 'DKK'), m = new Map(rows);
  it('key assumptions with their form labels and values', () => {
    expect(m.get('Date of birth')).toBe('01.03.1990');
    expect(m.get('Gross salary per year today')).toBe('600.000 kr');
    expect(m.get('Inflation')).toBe(`${+(I.inflation * 100).toFixed(2)}%`.replace('.', ','));
  });
  it('homes, work changes and children each get a line; an unset goal does not', () => {
    expect(m.get('Flat')).toBe('3.000.000 kr, bought 01.06.2028');
    expect(m.get('Sabbatical')).toBe('break 01.01.2030 to 01.07.2030');
    expect(m.get('Child')).toBe('born 01.05.2029');
    expect([...m.keys()].some(k => /goal/i.test(k))).toBe(false);
    expect(new Map(summaryRows({ ...I, goal: 5_000_000 }, 'DKK')).get('Net worth goal')).toBe('5.000.000 kr');
  });
  it('the markup escapes text and splits the assumptions into two tables', () => {
    const h = summaryHtml({ plan: 'A <b>', today: '06.12.2026', headline: 'H', subline: 'S', kpis: [['1', 'k']], chart: '', chartTitle: 'C', rows: [['a', '1'], ['b', '2'], ['c', '3']], note: 'N' });
    expect(h).toContain('A &lt;b&gt;');
    expect(h.match(/<table>/g)).toHaveLength(2);
    expect(h).not.toContain('<img');
  });
});
