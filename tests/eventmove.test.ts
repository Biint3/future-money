import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, HOME_DEFAULTS, dayOf, isoOf, run, type CareerStep, type Inputs, type PlanEvent } from '../src/engine';
import { addMonths, edgeDay, moveEdges, moveEvent, movesByAge, nudgeEvent } from '../src/ui/eventMove';

// born 1.3.1990, today 6.12.2026 (age 36), plan to 90: it ends on 1.1.2081
const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, startDate: '2026-12-06', birthDate: '1990-03-01', endAge: 90, retireAge: 65, payoutAge: 67, statePensionAge: 70,
  homes: [], career: [], children: [], ...over,
});
const brk = (from: string, to: string, name = 'Sabbatical'): CareerStep => ({ ...CAREER_DEFAULTS, kind: 'break', name, from, to });
const job = (from: string, name = 'New job'): CareerStep => ({ ...CAREER_DEFAULTS, kind: 'job', name, from, salaryFrom: 'continue' });
const ev = (I: Inputs, kind: PlanEvent['kind'], name?: string) => {
  const e = run(I).events.find(x => x.kind === kind && (name === undefined || x.name === name));
  if (!e) throw new Error(`no ${kind} event`);
  return e;
};
const d = dayOf;

describe('which events move', () => {
  it('future dates and ages move; what is already true today does not', () => {
    const I = base({
      homes: [{ ...HOME_DEFAULTS, name: 'Flat', ownedNow: true, sell: true, sellDate: '2040-01-01' }, { ...HOME_DEFAULTS, name: 'House', ownedNow: false, buyDate: '2030-06-01', sell: false }],
      career: [brk('2030-01-01', '2031-01-01')], children: ['2020-05-05', '2029-02-01'],
    });
    expect(moveEdges(I, ev(I, 'buy', 'House'))).toEqual(['at']);
    expect(moveEdges(I, ev(I, 'sell', 'Flat'))).toEqual(['at']);
    expect(moveEdges(I, ev(I, 'break'))).toEqual(['from', 'to', 'span']);
    expect(moveEdges(I, ev(I, 'retire'))).toEqual(['at']);
    expect(moveEdges(I, ev(I, 'child', 'Child 2'))).toEqual(['at']);
    // a child born before today has no event; one invented for it cannot move
    expect(moveEdges(I, { date: '2020-05-05', age: 30, kind: 'child', name: 'Child 1' })).toEqual([]);
    expect(movesByAge(ev(I, 'retire'))).toBe(true);
    expect(movesByAge(ev(I, 'break'))).toBe(false);
  });
});

describe('dates', () => {
  it('a purchase moves to the day it is dropped on, between today and its sale', () => {
    const I = base({ homes: [{ ...HOME_DEFAULTS, name: 'House', ownedNow: false, buyDate: '2030-06-01', sell: true, sellDate: '2045-01-01' }] });
    const e = ev(I, 'buy');
    const m = moveEvent(I, e, 'at', d('2032-03-01'))!;
    expect(m.inputs.homes[0].buyDate).toBe('2032-03-01');
    expect(m.text).toBe('Buy House on 01.03.2032');
    expect(I.homes[0].buyDate).toBe('2030-06-01'); // the inputs given are not changed
    expect(isoOf(moveEvent(I, e, 'at', d('2020-01-01'))!.day)).toBe('2026-12-07'); // not before tomorrow
    expect(isoOf(moveEvent(I, e, 'at', d('2050-01-01'))!.day)).toBe('2044-12-31'); // before its sale
  });

  it('a sale stays after its purchase', () => {
    const I = base({ homes: [{ ...HOME_DEFAULTS, name: 'House', ownedNow: false, buyDate: '2030-06-01', sell: true, sellDate: '2045-01-01' }] });
    expect(isoOf(moveEvent(I, ev(I, 'sell'), 'at', d('2028-01-01'))!.day)).toBe('2030-06-02');
  });

  it('a job change moves its first day; the run follows', () => {
    const I = base({ career: [job('2030-01-01')] });
    const m = moveEvent(I, ev(I, 'job'), 'at', d('2033-09-01'))!;
    expect(m.inputs.career[0].from).toBe('2033-09-01');
    expect(ev(m.inputs, 'job').date).toBe('2033-09-01');
  });

  it('a planned child moves; dates stay inside the plan', () => {
    const I = base({ children: ['2029-02-01'] });
    expect(moveEvent(I, ev(I, 'child'), 'at', d('2030-07-01'))!.inputs.children).toEqual(['2030-07-01']);
    expect(isoOf(moveEvent(I, ev(I, 'child'), 'at', d('2090-01-01'))!.day)).toBe('2080-12-31');
  });
});

describe('a break moves by its start, its end or as a whole', () => {
  const I = base({ career: [brk('2030-01-01', '2031-01-01')] });
  const e = ev(I, 'break');

  it('dragging the start keeps the end; it stays before the end', () => {
    const m = moveEvent(I, e, 'from', d('2030-06-01'))!;
    expect([m.inputs.career[0].from, m.inputs.career[0].to]).toEqual(['2030-06-01', '2031-01-01']);
    expect(m.text).toBe('Sabbatical: 01.06.2030 to 01.01.2031');
    expect(moveEvent(I, e, 'from', d('2032-01-01'))!.inputs.career[0].from).toBe('2030-12-31');
  });

  it('dragging the end keeps the start', () => {
    expect(edgeDay(I, e, 'to')).toBe(d('2031-01-01'));
    const m = moveEvent(I, e, 'to', d('2031-07-01'))!;
    expect([m.inputs.career[0].from, m.inputs.career[0].to]).toEqual(['2030-01-01', '2031-07-01']);
  });

  it('dragging the whole break moves it by whole months, keeping its length', () => {
    const m = moveEvent(I, e, 'span', d('2034-01-01'))!;
    expect([m.inputs.career[0].from, m.inputs.career[0].to]).toEqual(['2034-01-01', '2035-01-01']);
    // not before tomorrow: the first 1st of a month after today
    const early = moveEvent(I, e, 'span', d('2020-01-01'))!;
    expect([early.inputs.career[0].from, early.inputs.career[0].to]).toEqual(['2027-01-01', '2028-01-01']);
    // 18 months, moved a year earlier by the panel
    const J = base({ career: [brk('2029-01-01', '2030-07-01')] });
    const m2 = nudgeEvent(J, ev(J, 'break'), 'span', -12)!;
    expect([m2.inputs.career[0].from, m2.inputs.career[0].to]).toEqual(['2028-01-01', '2029-07-01']);
    expect(m2.where).toBe('01.01.2028–01.07.2029');
    expect(nudgeEvent(J, ev(J, 'break'), 'to', 1)!.inputs.career[0].to).toBe('2030-08-01');
  });

  it('the job you go back to moves with the end of the break', () => {
    const J = base({ career: [brk('2030-01-01', '2031-01-01'), job('2031-01-01', 'Back to work'), job('2040-01-01', 'Later job')] });
    const m = moveEvent(J, ev(J, 'break'), 'to', d('2031-09-01'))!;
    expect(m.inputs.career.map(c => c.from)).toEqual(['2030-01-01', '2031-09-01', '2040-01-01']);
  });
});

describe('ages land on a birthday', () => {
  const I = base();

  it('retirement moves to the nearest birthday', () => {
    // birthdays on 1 March: 1.11.2051 is 8 months after the 61st (1.3.2051), 4 before the 62nd
    const m = moveEvent(I, ev(I, 'retire'), 'at', d('2051-11-01'))!;
    expect(m.inputs.retireAge).toBe(62);
    expect(isoOf(m.day)).toBe('2052-03-01');
    expect(m.text).toBe('Retire at 62 (01.03.2052)');
    expect(m.where).toBe('age 62 (01.03.2052)');
    expect(moveEvent(I, ev(I, 'retire'), 'at', d('2051-05-01'))!.inputs.retireAge).toBe(61);
  });

  it('within the plan and the form bounds', () => {
    expect(moveEvent(I, ev(I, 'retire'), 'at', d('2000-01-01'))!.inputs.retireAge).toBe(37); // the next birthday
    expect(moveEvent(I, ev(I, 'state'), 'at', d('2030-01-01'))!.inputs.statePensionAge).toBe(60);
    expect(moveEvent(I, ev(I, 'payout'), 'at', d('2100-01-01'))!.inputs.payoutAge).toBe(90);
  });

  it("a partner's retirement counts from the partner's birthday", () => {
    const P = base({ partner: true, partnerBirth: '1992-08-15', partnerRetireAge: 65 });
    const m = moveEvent(P, ev(P, 'partner'), 'at', d('2052-09-01'))!;
    expect(m.inputs.partnerRetireAge).toBe(60);
    expect(isoOf(m.day)).toBe('2052-08-15');
  });
});

describe('nudging from the event panel', () => {
  it('moves dates by months and ages by years', () => {
    const I = base({ homes: [{ ...HOME_DEFAULTS, name: 'House', ownedNow: false, buyDate: '2030-01-31', sell: false }] });
    expect(nudgeEvent(I, ev(I, 'buy'), 'at', 1)!.inputs.homes[0].buyDate).toBe('2030-02-28');
    expect(nudgeEvent(I, ev(I, 'buy'), 'at', -12)!.inputs.homes[0].buyDate).toBe('2029-01-31');
    expect(nudgeEvent(I, ev(I, 'retire'), 'at', 12)!.inputs.retireAge).toBe(66);
    expect(nudgeEvent(I, ev(I, 'retire'), 'at', -12)!.inputs.retireAge).toBe(64);
  });

  it('adds months on the calendar', () => {
    expect(isoOf(addMonths(d('2030-01-31'), 1))).toBe('2030-02-28');
    expect(isoOf(addMonths(d('2032-01-31'), 1))).toBe('2032-02-29');
    expect(isoOf(addMonths(d('2030-03-15'), -3))).toBe('2029-12-15');
    expect(isoOf(addMonths(d('2030-12-01'), 13))).toBe('2032-01-01');
  });
});

describe("the partner's breaks and job changes move like yours", () => {
  const P = (partnerCareer: CareerStep[]) => base({
    partner: true, partnerBirth: '1992-01-01', partnerSalary: 400_000, partnerRetireAge: 65, partnerFrom: '2000-01-01', partnerCareer,
  });

  it('a future break moves by its start, end or whole; a job change by its date', () => {
    const I = P([brk('2030-01-01', '2031-01-01', 'Leave'), job('2031-01-01', 'Back')]);
    const b = ev(I, 'pbreak'), j = ev(I, 'pjob');
    expect(moveEdges(I, b)).toEqual(['from', 'to', 'span']);
    expect(moveEdges(I, j)).toEqual(['at']);
    expect(edgeDay(I, b, 'to')).toBe(d('2031-01-01'));
    const m = moveEvent(I, j, 'at', d('2032-03-01'))!;
    expect(m.inputs.partnerCareer[1].from).toBe('2032-03-01');
    expect(m.inputs.career).toEqual([]);
    expect(m.text).toBe('Partner: Back starts on 01.03.2032');
  });

  it('a longer break takes the job they go back to with it; yours stay', () => {
    const I = P([brk('2030-01-01', '2031-01-01', 'Leave'), job('2031-01-01', 'Back')]);
    const m = nudgeEvent(I, ev(I, 'pbreak'), 'to', 2)!;
    expect(m.inputs.partnerCareer[0].to).toBe('2031-03-01');
    expect(m.inputs.partnerCareer[1].from).toBe('2031-03-01');
    const s = nudgeEvent(I, ev(I, 'pbreak'), 'span', 12)!;
    expect([s.inputs.partnerCareer[0].from, s.inputs.partnerCareer[0].to]).toEqual(['2031-01-01', '2032-01-01']);
  });

  it('one that started before today does not move', () => {
    const I = P([brk('2026-01-01', '2027-06-01', 'Leave')]);
    const e = run(I).events.find(x => x.kind === 'pbreak');
    if (e) expect(moveEdges(I, e)).toEqual([]);
  });
});
