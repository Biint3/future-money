// Reading Kontoro's balances snapshot (docs/KONTORO.md): parsing, the first guess of each account's bucket,
// totals in DKK and past month-ends. Expected values worked out by hand from tests/fixtures/kontoro-snapshot-v1.json.
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/kontoro-snapshot-v1.json';
import schema from '../docs/kontoro-snapshot.schema.json';
import { checkInBalances, formBalances, guessBucket, parseSnapshot, pastBalances, readMapping, totals, type Snapshot } from '../src/ui/kontoro';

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
    expect(b).toEqual({ cash: 44_900, ask: 120_000, depot: 74_600, pension: 350_000, home: 0, debt: 1_200_000 });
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

  it('past month-ends: each account at its latest point on or before the date', () => {
    expect(pastBalances(snap(), {}, fx)).toEqual([
      // 31.10: checking 30.000, brokerage 9.000 € = 67.140 kr; the ASK has no point yet
      { date: '2026-10-31', b: { cash: 30_000, ask: 0, depot: 67_140, pension: 0, home: 0, debt: 0 } },
      // 30.11: checking 38.000, ASK 115.000, the brokerage still at its 31.10 value
      { date: '2026-11-30', b: { cash: 38_000, ask: 115_000, depot: 67_140, pension: 0, home: 0, debt: 0 } },
    ]);
  });

  it('the form takes no negative balance', () => {
    const f = formBalances({ cash: -2_000, ask: 5, depot: 0, pension: 1, home: 0, debt: 0 });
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
  const cards = { home: 3_000_000, debt: 2_000_000 };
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
