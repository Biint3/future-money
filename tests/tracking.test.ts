import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';
import { sanitizeInputs } from '../src/ui/schema';
import { sanitizeSaved } from '../src/ui/state';
import {
  MAX_PLANS, addPlan, balancesToday, checkInFromInputs, checkInNetWorth, emptyTrack, newerCopy, planFromRun,
  planPointDay, planValueAt, sanitizeTrack, trackVerdict, uniquePlanName, upsertCheckIn, type CheckIn, type SavedPlan,
} from '../src/ui/tracking';
import { dayOf } from '../src/engine';

const base = (): Inputs => ({ ...DEFAULTS, homes: [], startDate: '2027-03-15' });
const ck = (date: string, cash: number, id = date): CheckIn => ({ id, date, cash, ask: 0, depot: 0, pension: 0, home: 0, debt: 0, things: 0, note: '' });
const plan = (start: string, nw: number[], id = 'p'): SavedPlan => ({ id, name: id, savedOn: start, inputs: base(), start, nw });

describe('saved plan points', () => {
  it('point 0 is the start date, point k the 1st of the k-th month after it', () => {
    const p = plan('2027-03-15', [0, 1, 2, 3]);
    expect(planPointDay(p, 0)).toBe(dayOf('2027-03-15'));
    expect(planPointDay(p, 1)).toBe(dayOf('2027-04-01'));
    expect(planPointDay(p, 10)).toBe(dayOf('2028-01-01'));
  });

  it('interpolates by days between points', () => {
    // 15 March → 1 April is 17 days; 100 → 270. On 24 March (9 days in): 100 + 170·9/17 = 190.
    const p = plan('2027-03-15', [100, 270, 400]);
    expect(planValueAt(p, '2027-03-15')).toBe(100);
    expect(planValueAt(p, '2027-03-24')).toBeCloseTo(190, 9);
    expect(planValueAt(p, '2027-04-01')).toBe(270);
    // April has 30 days: 16 April is 15 days in, 270 + 130/2 = 335
    expect(planValueAt(p, '2027-04-16')).toBeCloseTo(335, 9);
    expect(planValueAt(p, '2027-05-01')).toBe(400);
  });

  it('is null outside the plan and for a bad date', () => {
    const p = plan('2027-03-15', [100, 270, 400]);
    expect(planValueAt(p, '2027-03-14')).toBeNull();
    expect(planValueAt(p, '2027-05-02')).toBeNull();
    expect(planValueAt(p, 'nope')).toBeNull();
  });

  it('saves a run\'s month points, rounded, starting today', () => {
    const res = run(base(), { points: true });
    const p = planFromRun('Mine', res, 'id1');
    expect(p.start).toBe('2027-03-15');
    expect(p.nw.length).toBe(res.points.length);
    expect(p.nw[0]).toBe(Math.round(res.points[0].netWorth));
    expect(planValueAt(p, res.points[5].date)).toBe(Math.round(res.points[5].netWorth));
    expect(() => planFromRun('x', run(base()), 'id')).toThrow();
  });
});

describe('verdict', () => {
  it('compares the latest check-in with the latest plan saved before it, linearly between points', () => {
    // plan A: 100 on 01.01, 200 on 01.02 → 16.01 is 15 of 31 days on: 100 + 100 × 15/31
    const A = plan('2027-01-01', [100, 200, 300], 'A'), B = { ...plan('2026-12-01', [50, 60, 70, 80], 'B'), savedOn: '2027-01-20' };
    const v = trackVerdict({ checkins: [ck('2027-01-01', 90), ck('2027-01-16', 180)], plans: [A, B] })!;
    expect(v.plan).toBe('A');
    expect(v.projected).toBeCloseTo(100 + 100 * 15 / 31, 9);
    expect(v.diff).toBeCloseTo(180 - (100 + 100 * 15 / 31), 9);
    expect(trackVerdict({ checkins: [], plans: [A] })).toBeNull();
    expect(trackVerdict({ checkins: [ck('2026-06-01', 1)], plans: [A] })).toBeNull();
  });
  it('gives repeated plan names a number', () => {
    const t = { checkins: [], plans: [plan('2027-01-01', [1], 'Plan of 05.12.2026'), plan('2027-01-01', [1], 'Plan of 05.12.2026 (2)')] };
    expect(uniquePlanName(t, 'Plan of 05.12.2026')).toBe('Plan of 05.12.2026 (3)');
    expect(uniquePlanName(t, 'Buy 2028')).toBe('Buy 2028');
  });
});

describe('check-ins', () => {
  it('net worth is the accounts plus homes minus loans', () => {
    expect(checkInNetWorth({ ...ck('2027-01-01', 10), ask: 20, depot: 30, pension: 40, home: 1000, debt: 700 })).toBe(400);
  });

  it('from the inputs: today\'s balances, homes owned today only', () => {
    const I: Inputs = {
      ...base(), cash: 1, ask: 2, depot: 3, pension: 4,
      homes: [
        { ...DEFAULTS.homes[0], ownedNow: true, price: 2_000_000, mortgageDebt: 1_200_000, bankDebt: 100_000 },
        { ...DEFAULTS.homes[0], ownedNow: false, price: 5_000_000 },
      ],
    };
    const c = checkInFromInputs(I, 'x');
    expect(c).toMatchObject({ date: '2027-03-15', cash: 1, ask: 2, depot: 3, pension: 4, home: 2_000_000, debt: 1_300_000 });
    expect(checkInNetWorth(c)).toBe(700_010);
  });

  it('today\'s balances count only homes owned today, with all their loans', () => {
    const I: Inputs = { ...base(), cash: 5, homes: [
      { ...DEFAULTS.homes[0], ownedNow: true, price: 3_000_000, mortgageDebt: 2_000_000, bankDebt: 0 },
      { ...DEFAULTS.homes[0], ownedNow: true, price: 1_000_000, mortgageDebt: 600_000, bankDebt: 50_000 },
      { ...DEFAULTS.homes[0], ownedNow: false, price: 9_000_000, mortgageDebt: 9, bankDebt: 9 },
    ] };
    expect(balancesToday(I)).toMatchObject({ cash: 5, home: 4_000_000, debt: 2_650_000 });
  });

  it('upsert keeps date order and replaces a check-in on the same date', () => {
    let t = emptyTrack();
    t = upsertCheckIn(t, ck('2027-05-01', 1, 'a'));
    t = upsertCheckIn(t, ck('2027-02-01', 2, 'b'));
    t = upsertCheckIn(t, ck('2027-05-01', 3, 'c'));
    expect(t.checkins.map(c => [c.date, c.cash])).toEqual([['2027-02-01', 2], ['2027-05-01', 3]]);
  });

  it('refuses plans past the maximum', () => {
    let t = emptyTrack();
    for (let i = 0; i < MAX_PLANS; i++) t = addPlan(t, plan('2027-01-01', [1], `p${i}`))!;
    expect(t.plans.length).toBe(MAX_PLANS);
    expect(addPlan(t, plan('2027-01-01', [1], 'extra'))).toBeNull();
  });
});

describe('loading saved tracking data', () => {
  const si = (x: unknown) => sanitizeInputs(x, base());

  it('drops malformed entries and sorts check-ins', () => {
    const t = sanitizeTrack({
      checkins: [ck('2027-06-01', 5), { ...ck('2027-01-01', 1), cash: 'x' }, ck('2027-02-30', 1), null, ck('2027-03-01', 4)],
      plans: [plan('2027-01-01', [1, 2]), { ...plan('2027-01-01', [1]), nw: [1, NaN] }, { ...plan('2027-01-01', [1]), name: 'n'.repeat(81) }],
    }, si);
    expect(t.checkins.map(c => c.date)).toEqual(['2027-03-01', '2027-06-01']);
    expect(t.plans.length).toBe(1);
    expect(sanitizeTrack('junk', si)).toEqual(emptyTrack());
  });

  it('keeps at most MAX_PLANS plans', () => {
    const plans = Array.from({ length: MAX_PLANS + 3 }, (_, i) => plan('2027-01-01', [1], `p${i}`));
    expect(sanitizeTrack({ plans }, si).plans.length).toBe(MAX_PLANS);
  });

  it('a saved state always starts today and has valid parts', () => {
    const s = sanitizeSaved({ cur: 'DKK', real: false, inp: { startDate: '2001-01-01', salary: 500_000 }, savedAt: 42, track: { checkins: [ck('2027-01-01', 1)] } });
    expect(s.cur).toBe('DKK');
    expect(s.real).toBe(false);
    expect(s.inp.salary).toBe(500_000);
    expect(s.inp.startDate).not.toBe('2001-01-01');
    expect(s.savedAt).toBe(42);
    expect(s.track.checkins.length).toBe(1);
    const d = sanitizeSaved(null);
    expect([d.cur, d.real, d.savedAt]).toEqual(['EUR', true, 0]);
  });

  it('keeps the more recently saved copy', () => {
    expect(newerCopy(100, null)).toBe('local');
    expect(newerCopy(100, 200)).toBe('cloud');
    expect(newerCopy(200, 100)).toBe('local');
    expect(newerCopy(100, 100)).toBe('same');
  });
});
