// Clicking a timeline event: its facts and the plan re-run without it.
import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, EXAMPLE_DEFAULTS, run, type Inputs } from '../src/engine';
import { eventInfo } from '../src/ui/eventInfo';

const at = (I: Inputs, age: number) => run(I).years.find(r => r.age === age)!.netWorth;

describe('event consequences', () => {
  const I: Inputs = { ...EXAMPLE_DEFAULTS, startDate: '2027-01-01' };
  const res = run(I, { points: true });

  it('a purchase: what you pay that day, and the plan without the home', () => {
    const e = res.events.find(x => x.kind === 'buy')!, info = eventInfo(res, e);
    expect(info.facts[0].amounts.map(a => a.dkk)).toEqual([e.amounts!.price, e.amounts!.cashOut, e.amounts!.loans]);
    expect(info.alt!.label).toBe(`not buying ${e.name}`);
    expect(info.alt!.diff[0].a).toBeCloseTo(at(I, I.retireAge), 4);
    expect(info.alt!.diff[0].b).toBeCloseTo(at({ ...I, homes: [] }, I.retireAge), 4);
  });

  it('retiring: compared with working one more year', () => {
    const e = res.events.find(x => x.kind === 'retire')!, info = eventInfo(res, e);
    expect(info.alt!.label).toBe('working one more year');
    expect(info.alt!.diff[1].b).toBeCloseTo(at({ ...I, retireAge: I.retireAge + 1 }, I.endAge), 4);
    expect(info.facts.some(x => /investment withdrawals/.test(x.text))).toBe(true);
  });

  it('a move from Denmark: exit tax and the plan staying', () => {
    const J: Inputs = { ...DEFAULTS, homes: [], startDate: '2027-01-01', depot: 1_000_000, depotMode: 'realisation', eqVol: 0,
      career: [{ ...CAREER_DEFAULTS, kind: 'move', name: 'Move', from: '2028-07-01', to: '2028-07-01', country: 'es' }] };
    const r = run(J), e = r.events.find(x => x.kind === 'move')!, info = eventInfo(r, e);
    expect(e.from).toBe('Denmark');
    expect(info.facts.some(x => /Exit tax.*deferred \(henstand\)/.test(x.text))).toBe(true);
    // paid at once when not deferred
    const paid = run({ ...J, exitDefer: false }), ep = paid.events.find(x => x.kind === 'move')!;
    expect(eventInfo(paid, ep).facts.some(x => /paid now/.test(x.text))).toBe(true);
    expect(info.alt!.label).toBe('staying in Denmark');
    expect(info.alt!.diff[1].b).toBeCloseTo(at({ ...J, career: [] }, J.endAge), 4);
  });

  it('a job change: compared without it', () => {
    const J: Inputs = { ...DEFAULTS, homes: [], startDate: '2027-01-01',
      career: [{ ...CAREER_DEFAULTS, kind: 'job', name: 'New job', from: '2030-01-01', salary: 800_000, salaryFrom: 'set' }] };
    const r = run(J), e = r.events.find(x => x.kind === 'job')!, info = eventInfo(r, e);
    expect(info.alt!.label).toBe('without New job');
    expect(info.alt!.diff[0].b).toBeCloseTo(at({ ...J, career: [] }, J.retireAge), 4);
  });
});

import { editTarget } from '../src/ui/eventInfo';
describe('edit this', () => {
  const ex: Inputs = { ...EXAMPLE_DEFAULTS, startDate: '2027-01-01' };
  const target = (I: Inputs, k: string) => { const r = run(I), e = r.events.find(x => x.kind === k)!; return editTarget(r.inputs, e); };
  it('points each event at its control', () => {
    expect(target(ex, 'buy')).toBe('h0_buyDate');
    expect(target(ex, 'retire')).toBe('f_retireAge');
    expect(target(ex, 'payout')).toBe('f_payoutAge');
    expect(target({ ...ex, children: ['2030-05-01'] }, 'child')).toBe('k0');
  });
  it('finds the career card of a job change', () => {
    const I: Inputs = { ...ex, career: [{ ...CAREER_DEFAULTS, kind: 'job', name: 'New job', from: '2030-01-01' }] };
    expect(target(I, 'job')).toBe('c0_card');
  });
});

describe('state pensions in words', () => {
  const move = (country: 'es' | 'flat') => ({ ...CAREER_DEFAULTS, id: 'm', kind: 'move' as const, name: 'Move', from: '2030-01-01', to: '2030-01-01', country });
  const base = (over: Partial<Inputs> = {}): Inputs => ({ ...DEFAULTS, homes: [], children: [], startDate: '2027-01-01', birthDate: '1987-01-01', retireAge: 60, statePension: 7000, statePensionAge: 70, eqVol: 0, penVol: 0, ...over });

  it("Spain: the folkepension alone, with Denmark's tax at source; Spain's own pension when it is higher", () => {
    const r = run(base({ career: [move('es')] }));
    const st = eventInfo(r, r.events.find(e => e.kind === 'state')!);
    expect(st.facts[0].text).toMatch(/^You get \d+% of the full folkepension/);
    const line = st.facts.find(x => /^Folkepension:/.test(x.text))!;
    expect(line.text).toMatch(/by Denmark at source/);
    expect(line.amounts[0].dkk).toBeLessThan(r.years.find(y => y.year === 2057)!.statePen); // Spain's pension is not in it
    const es = r.events.find(e => e.kind === 'esPension')!;
    // 30 years in Spain (2030–2059) earn more alone than the pro rata share with 15 years in Denmark
    expect(es.amounts?.own).toBe(1);
    expect(eventInfo(r, es).facts.some(x => /don't change it/.test(x.text))).toBe(true);
  });

  it('another country: no Danish tax at source in the wording', () => {
    const r = run(base({ career: [move('flat')] }));
    const line = eventInfo(r, r.events.find(e => e.kind === 'state')!).facts.find(x => /^Folkepension:/.test(x.text))!;
    expect(line.text).not.toMatch(/at source/);
  });
});
