import { describe, it, expect } from 'vitest';
import { EXAMPLE_DEFAULTS, HOME_DEFAULTS, type Home, type Inputs } from '../src/engine';
import { FIELDS, FIELD_BY_KEY, HOME_FIELDS, HOME_FIELD_BY_KEY, crossChecks, fieldError, sanitizeInputs, type Field, type NumField } from '../src/ui/schema';
import { fmtMoney, fmtMoneyExact, formatInput, inputToEngine, parseNumber } from '../src/ui/format';

const D = EXAMPLE_DEFAULTS;
const numField = (k: keyof Inputs) => FIELD_BY_KEY.get(k) as NumField;
const homeField = (k: keyof Home) => HOME_FIELD_BY_KEY.get(k) as NumField<Home>;
const withHome = (over: Partial<Home>, I: Partial<Inputs> = {}): Inputs => ({ ...D, ...I, homes: [{ ...HOME_DEFAULTS, ...over }] });
const keysOf = (I: Inputs) => crossChecks(I).map(i => i.keys);

describe('field schema', () => {
  it('covers every input exactly once (tax system in the header, homes in their cards)', () => {
    const keys = FIELDS.map(f => f.key).sort();
    const expected = (Object.keys(D) as (keyof Inputs)[]).filter(k => k !== 'taxSystem' && k !== 'homes').sort();
    expect(keys).toEqual(expected);
    expect(HOME_FIELDS.map(f => f.key).sort()).toEqual(Object.keys(HOME_DEFAULTS).sort());
  });
  it('accepts every example default', () => {
    for (const f of FIELDS) expect([f.key, fieldError(f, D[f.key])]).toEqual([f.key, null]);
    for (const f of HOME_FIELDS) expect([f.key, fieldError(f as Field<Home>, HOME_DEFAULTS[f.key])]).toEqual([f.key, null]);
    expect(crossChecks(D)).toEqual([]);
  });
  it('has min below max on every numeric field', () => {
    for (const f of [...FIELDS, ...HOME_FIELDS]) if ('min' in f) expect(f.min).toBeLessThan(f.max);
  });
  it('rejects out-of-bounds, non-integer and wrongly typed values', () => {
    expect(fieldError(homeField('downPct'), 1.01)).toBe('max');
    expect(fieldError(homeField('downPct'), -0.01)).toBe('min');
    expect(fieldError(homeField('downPct'), 1)).toBeNull();
    expect(fieldError(HOME_FIELD_BY_KEY.get('name')!, '  ')).toBe('type');
    expect(fieldError(HOME_FIELD_BY_KEY.get('use')!, 'rental')).toBeNull();
    expect(fieldError(numField('retireAge'), 64.5)).toBe('int');
    expect(fieldError(numField('salary'), NaN)).toBe('type');
    expect(fieldError(FIELD_BY_KEY.get('sweep')!, 'yes')).toBe('type');
    expect(fieldError(FIELD_BY_KEY.get('depotMode')!, 'realisation')).toBeNull();
    expect(fieldError(FIELD_BY_KEY.get('depotMode')!, 'other')).toBe('type');
  });
  it('tolerates float noise from the % conversion at a bound', () => {
    // 7 / 100 = 0.07000000000000001 in floating point
    expect(fieldError({ ...numField('eqReturn'), max: 0.07 }, 7 / 100)).toBeNull();
  });
});

describe('cross-field checks', () => {
  it('refuses a plan that ends before it starts', () => {
    expect(crossChecks({ ...D, endAge: 30, startAge: 30 })[0]).toMatchObject({ level: 'error', keys: ['endAge', 'startAge'] });
  });
  it('warns about a purchase or sale outside the plan years', () => {
    // plan runs 2027 + (90 − 30) = 2087
    expect(keysOf(withHome({ buyYear: 2026 }))).toEqual([['homes.0.buyYear']]);
    expect(keysOf(withHome({ buyYear: 2087 }))).toEqual([]);
    expect(keysOf(withHome({ buyYear: 2088 }))).toEqual([['homes.0.buyYear']]);
    expect(keysOf(withHome({ buyYear: 2026, ownedNow: true }))).toEqual([]);
    expect(keysOf(withHome({ sell: true, sellYear: 2028, buyYear: 2028 }))).toEqual([['homes.0.sellYear']]);
    expect(keysOf(withHome({ sell: true, sellYear: 2090 }))).toEqual([['homes.0.sellYear']]);
  });
  it('warns when down payment and loan exceed the price, and on the 5% / 80% / 60% rules', () => {
    expect(keysOf(withHome({ downPct: 0.25 }))).toEqual([['homes.0.downPct', 'homes.0.mortgagePct']]);
    expect(keysOf(withHome({ downPct: 0.04, mortgagePct: 0.8 }))).toEqual([['homes.0.downPct']]);
    expect(keysOf(withHome({ downPct: 0.1, mortgagePct: 0.85 }))).toEqual([['homes.0.mortgagePct']]);
    expect(keysOf(withHome({ downPct: 0.3, mortgagePct: 0.7, use: 'holiday' }))).toEqual([['homes.0.mortgagePct']]);
  });
  it('warns when the interest-only period covers the whole term, or loans exceed the value', () => {
    expect(keysOf(withHome({ ioYears: 30, mortgageTerm: 30 }))).toEqual([['homes.0.ioYears']]);
    expect(keysOf(withHome({ ioYears: 10, mortgageTerm: 30 }))).toEqual([]);
    expect(keysOf(withHome({ ownedNow: true, price: 1e6, mortgageDebt: 9e5, bankDebt: 2e5 }))).toEqual([['homes.0.mortgageDebt', 'homes.0.bankDebt']]);
  });
  it('names the home in its messages', () => {
    expect(crossChecks(withHome({ name: 'Cabin', buyYear: 2000 }))[0].msg).toMatch(/^Cabin: /);
  });
});

describe('sanitizing saved inputs', () => {
  it('keeps valid values, replaces invalid ones with defaults and drops unknown keys', () => {
    const s = sanitizeInputs({ salary: 700000, retireAge: '60', taxSystem: 'flat', bogus: 1, homes: [{ name: 'Flat', downPct: 3, price: 2e6, extra: 1 }, 'junk'] }, D);
    expect(s.salary).toBe(700000);
    expect(s.homes).toHaveLength(2);
    expect(s.homes[0]).toEqual({ ...HOME_DEFAULTS, name: 'Flat', price: 2e6 });
    expect(s.homes[1]).toEqual({ ...HOME_DEFAULTS, name: 'Home 2' });
    expect(s.retireAge).toBe(D.retireAge);
    expect(s.taxSystem).toBe('flat');
    expect('bogus' in s).toBe(false);
  });
  it('falls back to default ages when the saved ones cannot run', () => {
    const s = sanitizeInputs({ startAge: 95, endAge: 90 }, D);
    expect([s.startAge, s.endAge]).toEqual([D.startAge, D.endAge]);
  });
  it('migrates the old single purchase', () => {
    const s = sanitizeInputs({ buy: true, buyYear: 2027, startYear: 2027, price: 2e6, downPct: 0.1 }, D);
    expect(s.homes).toEqual([{ ...HOME_DEFAULTS, name: 'Home 1', buyYear: 2027, price: 2e6, downPct: 0.1 }]);
    expect(sanitizeInputs({ buy: false }, D).homes).toEqual([]);
  });
  it('returns defaults for garbage', () => {
    expect(sanitizeInputs(null, D)).toEqual(D);
    expect(sanitizeInputs('x', D)).toEqual(D);
  });
});

describe('European number parsing and display', () => {
  it('reads dots as thousands separators in money and whole numbers', () => {
    expect(parseNumber('700.000', 'money')).toBe(700000);
    expect(parseNumber('1.234.567,5', 'money')).toBe(1234567.5);
    expect(parseNumber('700 000 kr', 'money')).toBe(700000);
    expect(parseNumber('2.027', 'int')).toBe(2027);
  });
  it('reads a lone dot or a comma as the decimal point in percentages and decimals', () => {
    expect(parseNumber('2.6', 'pct')).toBe(2.6);
    expect(parseNumber('2,6', 'pct')).toBe(2.6);
    expect(parseNumber('23,39 %', 'pct')).toBe(23.39);
    expect(parseNumber('7.46', 'num')).toBe(7.46);
    expect(parseNumber('-1,5', 'pct')).toBe(-1.5);
  });
  it('returns NaN for empty or non-numeric text', () => {
    expect(parseNumber('', 'money')).toBeNaN();
    expect(parseNumber('abc', 'pct')).toBeNaN();
  });
  it('shows inputs with a decimal comma and dot thousands', () => {
    expect(formatInput(0.2339, 'pct', 'DKK', 7.46)).toBe('23,39');
    expect(formatInput(0.025, 'pct', 'DKK', 7.46)).toBe('2,5');
    expect(formatInput(7.46, 'num', 'DKK', 7.46)).toBe('7,46');
    expect(formatInput(600000, 'money', 'DKK', 7.46)).toBe('600.000');
    expect(formatInput(746000, 'money', 'EUR', 7.46)).toBe('100.000');
  });
  it('round-trips a typed value to the engine', () => {
    expect(inputToEngine(parseNumber('2,6', 'pct'), 'pct', 'DKK', 7.46)).toBeCloseTo(0.026, 12);
    expect(inputToEngine(parseNumber('100.000', 'money'), 'money', 'EUR', 7.46)).toBeCloseTo(746000, 6);
  });
  it('formats monthly money to the nearest 100 kr or 10 €', () => {
    expect(fmtMoneyExact(9_349, 'DKK', 7.46)).toBe('9.300 kr');
    expect(fmtMoneyExact(9_350, 'DKK', 7.46)).toBe('9.400 kr');
    expect(fmtMoneyExact(1_254 * 7.46, 'EUR', 7.46)).toBe('1.250 €');
    expect(fmtMoneyExact(-20, 'DKK', 7.46)).toBe('0 kr');
  });
  it('formats compact money', () => {
    expect(fmtMoney(1.49e6 * 7.46, 'EUR', 7.46)).toBe('1.49 M €');
    expect(fmtMoney(26.4e6, 'DKK', 7.46)).toBe('26.4 M kr');
    expect(fmtMoney(640e3 * 7.46, 'EUR', 7.46)).toBe('640 k €');
    expect(fmtMoney(500 * 7.46, 'EUR', 7.46)).toBe('500 €');
  });
});
