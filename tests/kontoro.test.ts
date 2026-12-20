// Reading Kontoro's balances snapshot (docs/KONTORO.md): parsing, the first guess of each account's bucket,
// totals in DKK and past month-ends. Expected values worked out by hand from tests/fixtures/kontoro-snapshot-v1.json.
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/kontoro-snapshot-v1.json';
import assets from './fixtures/kontoro-snapshot-assets.json';
import schema from '../docs/kontoro-snapshot.schema.json';
import { askShare, checkInBalances, formBalances, guessBucket, parseSnapshot, pastBalances, readMapping, readSplits, thingsFromSnapshot, totals, type Snapshot } from '../src/ui/kontoro';

const raw = fixture as Record<string, unknown> & { accounts: Record<string, unknown>[] };
const snap = (): Snapshot => { const r = parseSnapshot(raw); if ('error' in r) throw new Error(r.error); return r.snap; };
const fx = { eurDkk: 7.46, usdDkk: 6.4, chfDkk: 8 };

describe('Kontoro snapshot', () => {
  it('reads the example file', () => {
    const s = snap();
    expect(s.asOf).toBe('2026-12-06');
    expect(s.accounts).toHaveLength(9);
    expect(s.accounts[3]).toMatchObject({ currency: 'EUR', balance: 10000, dkk: 74600 });
  });

  it('refuses what is not one, or is broken', () => {
    expect(parseSnapshot({ v: 1 })).toEqual({ error: 'This is not a balances file from Kontoro.' });
    expect('error' in parseSnapshot({ ...raw, version: 2 })).toBe(true);
    expect('error' in parseSnapshot({ ...raw, asOf: '06.12.2026' })).toBe(true);
    expect('error' in parseSnapshot({ ...raw, accounts: [] })).toBe(true);
    expect('error' in parseSnapshot({ ...raw, accounts: [raw.accounts[0], raw.accounts[0]] })).toBe(true); // same id twice
    expect('error' in parseSnapshot({ ...raw, accounts: [{ id: 'a', name: 'A', currency: 'DKK' }] })).toBe(true); // no balance
  });

  it('keeps only history before the snapshot date, oldest first', () => {
    const a = { id: 'a', name: 'A', currency: 'DKK', balance: 1, history: [{ date: '2026-12-31', balance: 9 }, { date: '2026-11-30', balance: 2 }, { date: '2026-10-31', balance: 1 }] };
    const r = parseSnapshot({ ...raw, accounts: [a] });
    expect('snap' in r && r.snap.accounts[0].history!.map(p => p.date)).toEqual(['2026-10-31', '2026-11-30']);
  });

  it('guesses each account\'s bucket from its name, group and kind', () => {
    expect(snap().accounts.map(guessBucket)).toEqual(['cash', 'cash', 'ask', 'depot', 'pension', 'debt', 'ignore', 'cash', 'ignore']);
  });

  it('adds up today\'s balances in DKK', () => {
    // cash: 42.000 − 3.500 (card) + 1.000 $ × 6,4 = 44.900; the brokerage's 10.000 € at Kontoro's 74.600 kr
    const { b, skipped } = totals(snap(), {}, fx);
    expect(b).toEqual({ cash: 44_900, ask: 120_000, depot: 74_600, pension: 350_000, home: 0, debt: 1_200_000, things: 0 });
    expect(skipped).toEqual([]);
  });

  it('leaves out an account it cannot convert, and says which', () => {
    const { b, skipped } = totals(snap(), {}, { eurDkk: 7.46 });
    expect(b.cash).toBe(38_500);
    expect(skipped.map(a => a.id)).toEqual(['acc_usd']);
  });

  it('follows the person\'s choices over the guesses', () => {
    const { b } = totals(snap(), { acc_brokerage: 'ask', acc_pension: 'ignore' }, fx);
    expect(b.ask).toBe(194_600);
    expect(b.depot).toBe(0);
    expect(b.pension).toBe(0);
  });

  it('one broker account split between ASK and the investment account, today and in the past', () => {
    // the brokerage (74.600 kr) with 18.650 kr in ASK: a quarter
    const share = askShare(18_650, 74_600), m = { acc_brokerage: 'split' } as const;
    expect(share).toBe(0.25);
    const { b } = totals(snap(), m, fx, { acc_brokerage: share });
    expect(b.ask).toBe(120_000 + 18_650);
    expect(b.depot).toBe(74_600 - 18_650);
    // 31.10: 9.000 € = 67.140 kr, a quarter of it in ASK
    expect(pastBalances(snap(), m, fx, { acc_brokerage: share })[0].b).toMatchObject({ ask: 16_785, depot: 50_355 });
    // no share chosen: all of it in the investment account
    expect(totals(snap(), m, fx).b).toMatchObject({ ask: 120_000, depot: 74_600 });
  });

  it('the share in ASK stays within the account', () => {
    expect(askShare(100_000, 74_600)).toBe(1);
    expect(askShare(-5, 74_600)).toBe(0);
    expect(askShare(10, 0)).toBe(0);
    expect(readSplits({ a: 0.4, b: 1.2, c: 'x' })).toEqual({ a: 0.4 });
  });

  it('past month-ends: each account at its latest point on or before the date', () => {
    expect(pastBalances(snap(), {}, fx)).toEqual([
      // 31.10: checking 30.000, brokerage 9.000 € = 67.140 kr; the ASK has no point yet
      { date: '2026-10-31', b: { cash: 30_000, ask: 0, depot: 67_140, pension: 0, home: 0, debt: 0, things: 0 } },
      // 30.11: checking 38.000, ASK 115.000, the brokerage still at its 31.10 value
      { date: '2026-11-30', b: { cash: 38_000, ask: 115_000, depot: 67_140, pension: 0, home: 0, debt: 0, things: 0 } },
    ]);
  });

  it('the form takes no negative balance', () => {
    const f = formBalances({ cash: -2_000, ask: 5, depot: 0, pension: 1, home: 0, debt: 0, things: 0 });
    expect(f).toEqual({ cash: 0, ask: 5, depot: 0, pension: 1, negative: ['cash'] });
  });

  it('a remembered mapping keeps only known buckets', () => {
    expect(readMapping({ a: 'ask', b: 'gold', c: 3 })).toEqual({ a: 'ask' });
    expect(readMapping(null)).toEqual({});
  });

  it('the schema asks for what the parser needs', () => {
    expect(schema.required).toEqual(['format', 'version', 'asOf', 'accounts']);
    expect(schema.properties.accounts.items.required).toEqual(['id', 'name', 'currency', 'balance']);
    expect(schema.properties.version.const).toBe(1);
  });
});

describe('Kontoro check-in balances', () => {
  const cards = { home: 3_000_000, debt: 2_000_000, things: 0 };
  it('a loan mapped from Kontoro replaces the cards\' loans; the home value stays the cards\'', () => {
    const s = snap(), { b } = totals(s, {}, fx);
    const c = checkInBalances(b, s, {}, cards);
    expect(c).toMatchObject({ home: 3_000_000, homeFrom: 'cards', debt: 1_200_000, debtFrom: 'kontoro', cash: 44_900, pension: 350_000 });
  });
  it('with nothing mapped to homes or loans, both come from the cards', () => {
    const s = snap(), m = { acc_loan: 'ignore' } as const, { b } = totals(s, m, fx);
    expect(checkInBalances(b, s, m, cards)).toMatchObject({ home: 3_000_000, debt: 2_000_000, homeFrom: 'cards', debtFrom: 'cards' });
  });
});

describe('Kontoro: things you own', () => {
  const raw2 = assets as Record<string, unknown>;
  const snap2 = (): Snapshot => { const r = parseSnapshot(raw2); if ('error' in r) throw new Error(r.error); return r.snap; };

  it('reads the asset object; an unknown type is other, an unknown rule fixed, bad amounts dropped', () => {
    const a = snap2().accounts;
    expect(a[1].asset).toEqual({ type: 'vehicle', rule: 'declining', perYear: 0.15, floor: 2500, bought: { date: '2024-03-01', price: 25000 } });
    expect(a[2].asset).toEqual({ type: 'furniture', rule: 'straight', until: '2034-03-01', residual: 1000 });
    expect(a[5].asset).toEqual({ type: 'other', rule: 'fixed' });
    expect(a[0].asset).toBeUndefined();
  });

  it('reads sport gear (a bike) as its own type', () => {
    const r = parseSnapshot({ ...raw2, accounts: [{ id: 'b', name: 'Bike', currency: 'DKK', balance: 8000, kind: 'asset', asset: { type: 'sport', rule: 'declining', perYear: 0.15, floor: 1200 } }] });
    if ('error' in r) throw new Error(r.error);
    expect(r.snap.accounts[0].asset?.type).toBe('sport');
  });

  it('guesses: a home to Home value, other things to Things you own, a loan to Loan', () => {
    expect(snap2().accounts.map(guessBucket)).toEqual(['cash', 'things', 'things', 'things', 'home', 'things', 'debt']);
    // archived wins over everything
    expect(guessBucket({ ...snap2().accounts[1], archived: true })).toBe('ignore');
  });

  it('adds up things in DKK, today and in the past', () => {
    const { b } = totals(snap2(), {}, fx);
    // car 137.264 + sofa 8.000 + watch 5.000 $ × 6,4 = 32.000 + mystery 1.000
    expect(b).toEqual({ cash: 42_000, ask: 0, depot: 0, pension: 0, home: 3_000_000, debt: 50_000, things: 178_264 });
    expect(pastBalances(snap2(), {}, fx)[0].b.things).toBe(138_756);
  });

  it('makes one thing per account, with the rule in DKK at the account\'s own rate', () => {
    const T = thingsFromSnapshot(snap2(), {}, fx, [], '2026-12-06');
    expect(T.map(t => t.id)).toEqual(['acc_car', 'acc_sofa', 'acc_watch', 'acc_odd']);
    // the car: 2.500 € at 137.264 / 18.400 = 7,46 kr
    expect(T[0]).toMatchObject({ id: 'acc_car', name: 'Car', value: 137_264, rule: 'declining', perYear: 0.15 });
    expect(T[0].floor).toBeCloseTo(18_650, 6);
    expect(T[1]).toMatchObject({ rule: 'straight', until: '2034-03-01', residual: 1000, value: 8000 });
    // no DKK value: the plan's dollar rate
    expect(T[2]).toMatchObject({ rule: 'fixed', value: 32_000 });
    expect(T[3]).toMatchObject({ rule: 'fixed', value: 1000 });
  });

  it('replaces the things an earlier file made and keeps those made by hand', () => {
    const before = [
      { id: 't1', name: 'Bike', value: 5000, rule: 'fixed', perYear: 0, floor: 0, until: '2030-01-01', residual: 0 },
      { id: 'acc_car', name: 'Car', value: 150_000, rule: 'fixed', perYear: 0, floor: 0, until: '2030-01-01', residual: 0 },
      { id: 'acc_sofa', name: 'Sofa', value: 9000, rule: 'fixed', perYear: 0, floor: 0, until: '2030-01-01', residual: 0 },
    ] as const;
    // the sofa now left out: its thing goes too
    const T = thingsFromSnapshot(snap2(), { acc_sofa: 'ignore' }, fx, before.map(t => ({ ...t })), '2026-12-06');
    expect(T.map(t => [t.id, t.value])).toEqual([['t1', 5000], ['acc_car', 137_264], ['acc_watch', 32_000], ['acc_odd', 1000]]);
  });

  it('check-ins take things from Kontoro when an account goes there, else from the plan', () => {
    const s = snap2(), { b } = totals(s, {}, fx), plan = { home: 0, debt: 0, things: 40_000 };
    expect(checkInBalances(b, s, {}, plan)).toMatchObject({ things: 178_264, thingsFrom: 'kontoro' });
    const none = { acc_car: 'ignore', acc_sofa: 'ignore', acc_watch: 'ignore', acc_odd: 'ignore' } as const;
    expect(checkInBalances(totals(s, none, fx).b, s, none, plan)).toMatchObject({ things: 40_000, thingsFrom: 'cards' });
  });

  it('the schema documents the asset object and the kinds', () => {
    const acc = schema.properties.accounts.items.properties as Record<string, { description?: string; properties?: Record<string, unknown> }>;
    expect(acc.kind.description).toMatch(/'asset'/);
    expect(acc.kind.description).toMatch(/'loan'/);
    expect(Object.keys(acc.asset.properties!)).toEqual(['type', 'rule', 'perYear', 'floor', 'until', 'residual', 'bought']);
  });
});
