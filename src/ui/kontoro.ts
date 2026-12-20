// Balances from Kontoro (kontoro.app), the owner's money app: its "balances snapshot" (docs/KONTORO.md, schema
// in docs/kontoro-snapshot.schema.json) read into today's balances and check-ins. Kontoro's accounts are named by
// the person, so each is mapped to a bucket here (a guess first, then the person's choice, remembered by account
// id). Pure: no DOM, unit-tested.
import { THING_DEFAULTS, dayOf, isIsoDate, ymd, type Thing, type ThingRule } from '../engine';
import type { Balances } from './tracking';
import { MAX_THINGS, sanitizeThing } from './schema';

export const SNAPSHOT_FORMAT = 'kontoro-snapshot';
/** The newest version this app reads; older ones keep reading (none yet). */
export const SNAPSHOT_VERSION = 1;

/** One month-end (or any day-end) balance of an account. */
export interface SnapPoint { date: string; balance: number; dkk?: number }

/** Kontoro's types of things you own. */
export const ASSET_TYPES = ['home', 'vehicle', 'furniture', 'electronics', 'sport', 'watch', 'jewellery', 'art', 'collectible', 'other'] as const;
export type AssetType = typeof ASSET_TYPES[number];
const RULES: readonly ThingRule[] = ['fixed', 'declining', 'straight', 'growing'];

/**
 * A thing you own, on an account of kind 'asset': its type and how Kontoro values it. Amounts in the account's
 * currency, major units. An unknown type reads as 'other', an unknown rule as 'fixed'.
 */
export interface SnapAsset {
  type: AssetType; rule: ThingRule;
  /** declining: the share lost a year; growing: gained (decimal). */
  perYear?: number;
  floor?: number;
  until?: string;
  residual?: number;
  bought?: { date: string; price: number };
}

export interface SnapAccount {
  id: string; name: string; group: string; currency: string;
  /** At the end of `asOf`, in the account's currency (major units: 1234.56). Loans and cards are negative. */
  balance: number;
  /** The same in DKK at Kontoro's rate of that day, when it has one. */
  dkk?: number;
  /** Kontoro's account kind: '' (normal), 'owed' (money others owe you), 'spread' (spreading a cost), 'asset' (a thing you own), 'loan'. */
  kind?: string;
  /** On an 'asset' account: what it is and how its value changes. */
  asset?: SnapAsset;
  archived?: boolean;
  /** Earlier balances, oldest first. */
  history?: SnapPoint[];
}

export interface Snapshot { version: number; exported: string; asOf: string; accounts: SnapAccount[] }

/**
 * Where an account's balance goes. 'debt' and 'home' only go to check-ins (homes have their own cards). 'split':
 * one broker account holding both an ASK and an investment account (Saxo, Nordnet): a share to ASK, the rest in the
 * investment account. 'things': a thing you own (a car, a watch, art), one thing in the plan per account.
 */
export type Bucket = 'cash' | 'ask' | 'depot' | 'split' | 'pension' | 'home' | 'things' | 'debt' | 'ignore';
export const BUCKETS: readonly (readonly [Bucket, string])[] = [
  ['cash', 'Cash'], ['ask', 'ASK'], ['depot', 'Investment account'], ['split', 'ASK + investment account'], ['pension', 'Pension'],
  ['home', 'Home value'], ['things', 'Things you own'], ['debt', 'Loan'], ['ignore', 'Leave out'],
];
export type Mapping = Record<string, Bucket>;
/** For accounts split between ASK and the investment account: the share in ASK (0 to 1), by account id. Past
 * balances are split in the same proportion as today's. Without one, all of it is the investment account's. */
export type Splits = Record<string, number>;

/** The share in ASK from today's amount in it, both in DKK (at most the whole account; nothing of an empty one). */
export const askShare = (askDkk: number, accountDkk: number): number =>
  accountDkk > 0 && Number.isFinite(askDkk) ? Math.min(1, Math.max(0, askDkk / accountDkk)) : 0;

const MAX_ACCOUNTS = 500, MAX_POINTS = 1200;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const str = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max;

/** Whether parsed JSON says it is a Kontoro snapshot (then its errors are about that, not about a backup). */
export const looksLikeSnapshot = (x: unknown): boolean => isObj(x) && x.format === SNAPSHOT_FORMAT;

/** Reads a snapshot; anything malformed is refused with a sentence for the person. */
export function parseSnapshot(x: unknown): { snap: Snapshot } | { error: string } {
  if (!looksLikeSnapshot(x)) return { error: 'This is not a balances file from Kontoro.' };
  const o = x as Record<string, unknown>;
  if (!num(o.version) || o.version < 1) return { error: 'This Kontoro file has no version.' };
  if (o.version > SNAPSHOT_VERSION) return { error: `This Kontoro file is a newer version (${o.version}) than this page reads (${SNAPSHOT_VERSION}). Reload the page for the newest version.` };
  if (!isIsoDate(o.asOf)) return { error: 'This Kontoro file has no valid date for its balances.' };
  if (!Array.isArray(o.accounts) || o.accounts.length === 0) return { error: 'This Kontoro file has no accounts.' };
  if (o.accounts.length > MAX_ACCOUNTS) return { error: 'This Kontoro file has too many accounts to read.' };
  const accounts: SnapAccount[] = [], ids = new Set<string>();
  for (const a of o.accounts) {
    if (!isObj(a) || !str(a.id, 100) || !a.id || ids.has(a.id) || !str(a.name, 200) || !num(a.balance) || !str(a.currency, 10)) {
      return { error: 'An account in this Kontoro file is incomplete (each needs an id, a name, a currency and a balance).' };
    }
    ids.add(a.id);
    const history: SnapPoint[] = [];
    if (Array.isArray(a.history)) {
      for (const p of a.history.slice(-MAX_POINTS)) {
        if (isObj(p) && isIsoDate(p.date) && num(p.balance) && p.date < (o.asOf as string)) history.push({ date: p.date, balance: p.balance, ...(num(p.dkk) ? { dkk: p.dkk } : {}) });
      }
      history.sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : 0));
    }
    const asset = parseAsset(a.asset);
    accounts.push({
      id: a.id, name: a.name, group: str(a.group, 200) ? a.group : '', currency: a.currency.toUpperCase(), balance: a.balance,
      ...(num(a.dkk) ? { dkk: a.dkk } : {}), kind: str(a.kind, 20) ? a.kind : '', archived: a.archived === true,
      ...(history.length ? { history } : {}), ...(asset ? { asset } : {}),
    });
  }
  return { snap: { version: o.version, exported: str(o.exported, 40) ? o.exported : '', asOf: o.asOf as string, accounts } };
}

/** An account's optional `asset` object; malformed amounts are dropped, an unknown type is 'other', an unknown rule 'fixed'. */
function parseAsset(x: unknown): SnapAsset | undefined {
  if (!isObj(x)) return undefined;
  const type = (ASSET_TYPES as readonly string[]).includes(x.type as string) ? x.type as AssetType : 'other';
  const rule = RULES.includes(x.rule as ThingRule) ? x.rule as ThingRule : 'fixed';
  const pos = (v: unknown): v is number => num(v) && v >= 0;
  const b = isObj(x.bought) && isIsoDate(x.bought.date) && pos(x.bought.price) ? { date: x.bought.date, price: x.bought.price } : undefined;
  return {
    type, rule, ...(pos(x.perYear) ? { perYear: x.perYear } : {}), ...(pos(x.floor) ? { floor: x.floor } : {}),
    ...(isIsoDate(x.until) ? { until: x.until } : {}), ...(pos(x.residual) ? { residual: x.residual } : {}), ...(b ? { bought: b } : {}),
  };
}

/** A first guess of an account's bucket from its name, group and kind; the person can change it. */
export function guessBucket(a: SnapAccount): Bucket {
  if (a.archived || a.kind === 'owed' || a.kind === 'spread') return 'ignore';
  // Kontoro says what it is: a home's value goes with the home cards, any other thing you own is one
  if (a.kind === 'asset') return a.asset?.type === 'home' ? 'home' : 'things';
  if (a.kind === 'loan') return 'debt';
  const t = `${a.name} ${a.group}`.toLowerCase();
  if (/\bask\b|aktiesparekonto/.test(t)) return 'ask';
  if (/pension|\bpfa\b|velliv|danica|sampension|aldersopsparing|livrente|\b401k\b|\bira\b|pillar|säule|plan de pensiones/.test(t)) return 'pension';
  if (/mortgage|realkredit|boliglån|\bloan\b|\blån\b|hipoteca|préstamo|prestamo/.test(t)) return 'debt';
  if (/\b(house|home|apartment|flat|property|lejlighed|ejendom|hus|bolig|vivienda|piso|casa)\b/.test(t)) return 'home';
  if (/invest|depot|brokerage|nordnet|saxo|\betf\b|stock|share|aktie|fund|fond|crypto|bitcoin/.test(t)) return 'depot';
  return 'cash';
}

/** Exchange rates the plan already has (DKK per unit). */
export interface Fx { eurDkk: number; usdDkk?: number; chfDkk?: number }

/** An amount in DKK: Kontoro's own conversion when given, else the plan's rates; null for another currency. */
export function toDkk(amount: number, currency: string, dkk: number | undefined, fx: Fx): number | null {
  if (dkk !== undefined) return dkk;
  const rate = ({ DKK: 1, EUR: fx.eurDkk, USD: fx.usdDkk, CHF: fx.chfDkk } as Record<string, number | undefined>)[currency];
  return rate ? amount * rate : null;
}

const ZERO = (): Balances => ({ cash: 0, ask: 0, depot: 0, pension: 0, home: 0, debt: 0, things: 0 });
const add = (b: Balances, bucket: Bucket, v: number, share = 0) => {
  if (bucket === 'ignore') return;
  if (bucket === 'split') { b.ask += v * share; b.depot += v * (1 - share); return; }
  if (bucket === 'debt') b.debt -= v; // a loan's balance is negative: owed is positive
  else b[bucket] += v;
};

/** The bucket each account goes to: the person's choice when made, else the guess. */
export const bucketOf = (a: SnapAccount, m: Mapping): Bucket => m[a.id] ?? guessBucket(a);

/**
 * Balances by bucket at the snapshot's date (DKK), and the accounts that could not be converted (another
 * currency without Kontoro's DKK value: left out).
 */
export function totals(s: Snapshot, m: Mapping, fx: Fx, sp: Splits = {}): { b: Balances; skipped: SnapAccount[] } {
  const b = ZERO(), skipped: SnapAccount[] = [];
  for (const a of s.accounts) {
    const bucket = bucketOf(a, m);
    if (bucket === 'ignore') continue;
    const v = toDkk(a.balance, a.currency, a.dkk, fx);
    if (v === null) { skipped.push(a); continue; }
    add(b, bucket, v, sp[a.id]);
  }
  return { b, skipped };
}

/**
 * Past balances by bucket, one per date found in any account's history (before the snapshot's date). An
 * account without a point on a date counts with its latest earlier point (0 before its first one).
 */
export function pastBalances(s: Snapshot, m: Mapping, fx: Fx, sp: Splits = {}): { date: string; b: Balances }[] {
  const dates = [...new Set(s.accounts.flatMap(a => (a.history ?? []).map(p => p.date)))].sort();
  return dates.map(date => {
    const b = ZERO();
    for (const a of s.accounts) {
      const bucket = bucketOf(a, m);
      if (bucket === 'ignore' || !a.history) continue;
      let p: SnapPoint | undefined;
      for (const x of a.history) { if (x.date <= date) p = x; else break; }
      if (!p) continue;
      const v = toDkk(p.balance, a.currency, p.dkk, fx);
      if (v !== null) add(b, bucket, v, sp[a.id]);
    }
    return { date, b };
  });
}

/** Today's balances for the form (they can't be negative there): cash, ASK, investment account, pension. */
export function formBalances(b: Balances): { cash: number; ask: number; depot: number; pension: number; negative: ('cash' | 'ask' | 'depot' | 'pension')[] } {
  const keys = ['cash', 'ask', 'depot', 'pension'] as const;
  const negative = keys.filter(k => b[k] < 0);
  return { cash: Math.max(0, b.cash), ask: Math.max(0, b.ask), depot: Math.max(0, b.depot), pension: Math.max(0, b.pension), negative };
}

/**
 * A check-in's balances from Kontoro's: the four accounts as the form takes them, and home values, loans and things
 * you own each from Kontoro when an account goes there, else from the plan (`cards`: the home cards and things, today's).
 */
export function checkInBalances(x: Balances, s: Snapshot, m: Mapping, cards: Pick<Balances, 'home' | 'debt' | 'things'>): Balances & { homeFrom: 'kontoro' | 'cards'; debtFrom: 'kontoro' | 'cards'; thingsFrom: 'kontoro' | 'cards' } {
  const f = formBalances(x), used = new Set(s.accounts.map(a => bucketOf(a, m)));
  const homeFrom = used.has('home') ? 'kontoro' : 'cards', debtFrom = used.has('debt') ? 'kontoro' : 'cards', thingsFrom = used.has('things') ? 'kontoro' : 'cards';
  return {
    cash: f.cash, ask: f.ask, depot: f.depot, pension: f.pension,
    home: homeFrom === 'kontoro' ? x.home : cards.home, debt: debtFrom === 'kontoro' ? x.debt : cards.debt,
    things: thingsFrom === 'kontoro' ? x.things : cards.things, homeFrom, debtFrom, thingsFrom,
  };
}

/**
 * Things you own from the accounts that go to 'things': one per account, its id Kontoro's account id, today's value
 * in DKK and Kontoro's rule with its amounts converted at the account's own rate (`dkk / balance`, else the plan's
 * rates). Things in `list` with the id of any account in the file are replaced (or dropped, when the account now
 * goes elsewhere); things made by hand stay. `start`: the plan's start date, for a straight line with no end date.
 */
export function thingsFromSnapshot(s: Snapshot, m: Mapping, fx: Fx, list: readonly Thing[], start: string): Thing[] {
  const ids = new Set(s.accounts.map(a => a.id));
  const kept = list.filter(t => !t.id || !ids.has(t.id));
  const made: Thing[] = [];
  for (const a of s.accounts) {
    if (bucketOf(a, m) !== 'things') continue;
    const v = toDkk(a.balance, a.currency, a.dkk, fx);
    if (v === null) continue;
    const rate = a.dkk !== undefined && a.balance !== 0 ? a.dkk / a.balance : toDkk(1, a.currency, undefined, fx) ?? 1;
    const x = a.asset, y = ymd(dayOf(start)).y;
    made.push(sanitizeThing({
      id: a.id, name: a.name.trim().slice(0, 40) || 'Thing', value: Math.max(0, v), rule: x?.rule ?? 'fixed',
      perYear: x?.perYear ?? THING_DEFAULTS.perYear, floor: (x?.floor ?? 0) * rate,
      until: x?.until ?? `${y + 5}-01-01`, residual: (x?.residual ?? 0) * rate,
    }));
  }
  return [...kept, ...made].slice(0, MAX_THINGS);
}

/** The remembered splits, from what was stored (shares outside 0 to 1 dropped). */
export function readSplits(x: unknown): Splits {
  const out: Splits = {};
  if (!isObj(x)) return out;
  for (const [k, v] of Object.entries(x)) if (num(v) && v >= 0 && v <= 1) out[k] = v;
  return out;
}

/** The remembered mapping, from what was stored (unknown buckets dropped). */
export function readMapping(x: unknown): Mapping {
  const out: Mapping = {};
  if (!isObj(x)) return out;
  const ok = new Set(BUCKETS.map(b => b[0]));
  for (const [k, v] of Object.entries(x)) if (typeof v === 'string' && ok.has(v as Bucket)) out[k] = v as Bucket;
  return out;
}
