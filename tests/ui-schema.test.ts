import { describe, it, expect } from 'vitest';
import { EXAMPLE_DEFAULTS, type Inputs } from '../src/engine';
import { FIELDS, FIELD_BY_KEY, crossChecks, fieldError, sanitizeInputs, type NumField } from '../src/ui/schema';
import { fmtMoney, formatInput, inputToEngine, parseNumber } from '../src/ui/format';

const D = EXAMPLE_DEFAULTS;
const numField = (k: keyof Inputs) => FIELD_BY_KEY.get(k) as NumField;

describe('field schema', () => {
  it('covers every input except the tax system (chosen in the header) exactly once', () => {
    const keys = FIELDS.map(f => f.key).sort();
    const expected = (Object.keys(D) as (keyof Inputs)[]).filter(k => k !== 'taxSystem').sort();
    expect(keys).toEqual(expected);
  });
  it('accepts every example default', () => {
    for (const f of FIELDS) expect([f.key, fieldError(f, D[f.key])]).toEqual([f.key, null]);
    expect(crossChecks(D)).toEqual([]);
  });
  it('has min below max on every numeric field', () => {
    for (const f of FIELDS) if ('min' in f) expect(f.min).toBeLessThan(f.max);
  });
  it('rejects out-of-bounds, non-integer and wrongly typed values', () => {
    expect(fieldError(numField('downPct'), 1.01)).toBe('max');
    expect(fieldError(numField('downPct'), -0.01)).toBe('min');
    expect(fieldError(numField('downPct'), 1)).toBeNull();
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
  it('warns about a purchase outside the plan years', () => {
    // plan runs 2027 + (90 − 30) = 2087
    expect(crossChecks({ ...D, buyYear: 2026 }).map(i => i.keys)).toEqual([['buyYear']]);
    expect(crossChecks({ ...D, buyYear: 2087 })).toEqual([]);
    expect(crossChecks({ ...D, buyYear: 2088 }).map(i => i.keys)).toEqual([['buyYear']]);
    expect(crossChecks({ ...D, buyYear: 2026, buy: false })).toEqual([]);
  });
  it('warns when down payment and loan exceed the price, and on the 5% / 80% rules', () => {
    expect(crossChecks({ ...D, downPct: 0.25 }).map(i => i.keys)).toEqual([['downPct', 'mortgagePct']]);
    expect(crossChecks({ ...D, downPct: 0.04, mortgagePct: 0.8 }).map(i => i.keys)).toEqual([['downPct']]);
    expect(crossChecks({ ...D, downPct: 0.1, mortgagePct: 0.85 }).map(i => i.keys)).toEqual([['mortgagePct']]);
  });
  it('warns when the interest-only period covers the whole term', () => {
    expect(crossChecks({ ...D, ioYears: 30, mortgageTerm: 30 }).map(i => i.keys)).toEqual([['ioYears']]);
    expect(crossChecks({ ...D, ioYears: 10, mortgageTerm: 30 })).toEqual([]);
  });
});

describe('sanitizing saved inputs', () => {
  it('keeps valid values, replaces invalid ones with defaults and drops unknown keys', () => {
    const s = sanitizeInputs({ salary: 700000, downPct: 3, retireAge: '60', taxSystem: 'flat', bogus: 1 }, D);
    expect(s.salary).toBe(700000);
    expect(s.downPct).toBe(D.downPct);
    expect(s.retireAge).toBe(D.retireAge);
    expect(s.taxSystem).toBe('flat');
    expect('bogus' in s).toBe(false);
  });
  it('falls back to default ages when the saved ones cannot run', () => {
    const s = sanitizeInputs({ startAge: 95, endAge: 90 }, D);
    expect([s.startAge, s.endAge]).toEqual([D.startAge, D.endAge]);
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
  it('formats compact money', () => {
    expect(fmtMoney(1.49e6 * 7.46, 'EUR', 7.46)).toBe('1.49 M €');
    expect(fmtMoney(26.4e6, 'DKK', 7.46)).toBe('26.4 M kr');
    expect(fmtMoney(640e3 * 7.46, 'EUR', 7.46)).toBe('640 k €');
    expect(fmtMoney(500 * 7.46, 'EUR', 7.46)).toBe('500 €');
  });
});
