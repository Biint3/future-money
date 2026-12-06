import { describe, expect, it } from 'vitest';
import { DEFAULTS, run } from '../src/engine';
import { assignSlots, rerunFrom, scenarioDiff, sideBySide } from '../src/ui/compare';
import { fmtMoney } from '../src/ui/format';

describe('scenario compare', () => {
  const I = { ...DEFAULTS, startDate: '2026-12-06' };
  it('a saved plan is re-run from today', () => {
    const b = rerunFrom({ ...I, startDate: '2025-01-01', living: I.living + 1000 }, '2026-12-06');
    expect(b.points[0].date).toBe('2026-12-06');
    expect(b.inputs.living).toBe(I.living + 1000);
  });
  it('figures are read from each run at the same ages', () => {
    const a = run(I), b = run({ ...I, living: I.living * 1.2 });
    const d = scenarioDiff(a, b, true);
    const r65 = a.years.find(y => y.age === I.retireAge)!;
    expect(d[0].a).toBeCloseTo(r65.netWorth / r65.deflator, 6);
    expect(d[0].b!).toBeLessThan(d[0].a!); // spending more leaves less
    expect(d.map(x => x.kind)).toEqual(['money', 'money', 'age', 'age']);
    expect(scenarioDiff(a, a, false)[1].a).toBe(a.years.find(y => y.age === I.endAge)!.netWorth);
  });
});

describe('plans side by side', () => {
  const I = { ...DEFAULTS, startDate: '2026-12-06', birthDate: '1990-03-01', endAge: 90, retireAge: 65 };
  const money = (d: number) => fmtMoney(d, 'DKK', 7.46);
  const plan = (id: string, over = {}, chance: number | null = null) => ({ id, name: id, res: run({ ...I, ...over }), chance });

  it('the first plan is the reference; each other cell says how it differs', () => {
    const P = [plan('base', {}, 0.93), plan('more', { living: I.living * 1.3 }, 0.6), plan('same', {}, null)];
    const R = sideBySide(P, 65, true, money);
    expect(R.map(r => r.label)).toEqual(['Net worth at 65', 'Net worth at 90', 'Net worth reaches 1 M€ at', 'Financially independent at', 'Debt-free at', 'Taxes paid, today to 90', 'Chance the money lasts to 90']);
    expect(R.every(r => r.cells[0].delta === null)).toBe(true);
    // the same plan is the same everywhere; spending more leaves less at 65
    expect(R[0].cells[2].delta).toEqual({ text: 'same', better: null });
    const r65 = P[0].res.years.find(y => y.age === 65)!, o65 = P[1].res.years.find(y => y.age === 65)!;
    const d = o65.netWorth / o65.deflator - r65.netWorth / r65.deflator;
    expect(d).toBeLessThan(0);
    expect(R[0].cells[1]).toEqual({ text: money(o65.netWorth / o65.deflator), delta: { text: `▼ −${money(-d)}`, better: false } });
    // the chance in whole points; one not simulated yet says so
    expect(R[6].cells.map(c => c.text)).toEqual(['93%', '60%', 'simulating…']);
    expect(R[6].cells[1].delta).toEqual({ text: '▼ 33 points', better: false });
  });

  it('taxes: summed in today\'s money from each year\'s prices; the difference is neither better nor worse', () => {
    const P = [plan('base'), plan('earlier', { retireAge: 60 })];
    const R = sideBySide(P, 60, true, money, 'earlier');
    // the plans retire at different ages: the label says whose age 60 is
    expect(R[0].label).toBe("Net worth at 60 (earlier's retirement age)");
    expect(sideBySide(P.slice(0, 1), 65, true, money, 'base')[0].label).toBe('Net worth at 65');
    const sum = (res: typeof P[0]['res']) => res.years.reduce((t, r) => t + (r.incomeTax + r.shareTax + r.askTax + r.palTax + r.propTax) / r.priceIndex, 0);
    expect(R[5].cells[0].text).toBe(money(sum(P[0].res)));
    const less = sum(P[1].res) < sum(P[0].res);
    expect(R[5].cells[1].delta).toEqual({ text: `${less ? '−' : '+'}${money(Math.abs(sum(P[1].res) - sum(P[0].res)))}`, better: null });
  });

  it('ages: earlier is better; one plan reaching what the other does not', () => {
    const P = [plan('base'), plan('rich', { cash: 20_000_000 })];
    const R = sideBySide(P, 65, true, money);
    const [b, r] = [R[2].cells[0].text, R[2].cells[1].text];
    expect(+r).toBeLessThan(+b);
    expect(R[2].cells[1].delta).toEqual({ text: `▲ ${+b - +r} year${+b - +r === 1 ? '' : 's'} earlier`, better: true });
  });
});

describe('line patterns of compared plans', () => {
  it('keeps a plan\'s pattern when another is unticked, and fills the lowest gap', () => {
    let m = assignSlots(new Map(), ['a', 'b', 'c']);
    expect([...m]).toEqual([['a', 0], ['b', 1], ['c', 2]]);
    m = assignSlots(m, ['b', 'c']); // a unticked: b and c keep theirs
    expect(m.get('b')).toBe(1); expect(m.get('c')).toBe(2);
    m = assignSlots(m, ['b', 'c', 'd']); // d takes the free 0
    expect(m.get('d')).toBe(0);
    m = assignSlots(m, ['b', 'c', 'd', 'saved']);
    expect(m.get('saved')).toBe(3);
  });
});
