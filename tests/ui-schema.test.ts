import { describe, it, expect } from 'vitest';
import { CAREER_DEFAULTS, EXAMPLE_DEFAULTS, HOME_DEFAULTS, type Home, type Inputs } from '../src/engine';
import { FIELDS, FIELD_BY_KEY, HOME_FIELDS, HOME_FIELD_BY_KEY, crossChecks, fieldError, newCareerStep, sanitizeInputs, type Field, type NumField } from '../src/ui/schema';
import { fmtDate, fmtMoney, fmtMoneyExact, formatInput, inputToEngine, parseDate, parseNumber } from '../src/ui/format';

const D = EXAMPLE_DEFAULTS;
const numField = (k: keyof Inputs) => FIELD_BY_KEY.get(k) as NumField;
const homeField = (k: keyof Home) => HOME_FIELD_BY_KEY.get(k) as NumField<Home>;
const withHome = (over: Partial<Home>, I: Partial<Inputs> = {}): Inputs => ({ ...D, ...I, homes: [{ ...HOME_DEFAULTS, ...over }] });
const keysOf = (I: Inputs) => crossChecks(I).map(i => i.keys);

describe('field schema', () => {
  it('covers every input exactly once (tax system in the header, homes in their cards, the start date is today)', () => {
    const keys = FIELDS.map(f => f.key).sort();
    const expected = (Object.keys(D) as (keyof Inputs)[]).filter(k => k !== 'taxSystem' && k !== 'homes' && k !== 'career' && k !== 'partnerCareer' && k !== 'children' && k !== 'things' && k !== 'startDate').sort();
    expect(keys).toEqual(expected);
    expect(HOME_FIELDS.map(f => f.key).sort()).toEqual(Object.keys(HOME_DEFAULTS).sort());
  });
  it('accepts every example default', () => {
    for (const f of FIELDS) expect([f.key, fieldError(f, D[f.key])]).toEqual([f.key, null]);
    for (const f of HOME_FIELDS) expect([f.key, fieldError(f as Field<Home>, HOME_DEFAULTS[f.key])]).toEqual([f.key, null]);
    expect(crossChecks(D)).toEqual([]);
  });
  it('warns when the retirement age is not above today\'s age', () => {
    const w = crossChecks({ ...D, birthDate: '1997-01-01', startDate: '2026-12-05', retireAge: 20 });
    expect(w.find(i => i.keys.includes('retireAge'))?.msg).toMatch(/You are 29 today.*already retired/);
  });
  it('refuses an aldersopsparing part larger than the pension', () => {
    expect(keysOf({ ...D, pension: 100_000, alderNow: 150_000 })).toContainEqual(['alderNow']);
    expect(keysOf({ ...D, pension: 100_000, alderNow: 100_000 })).not.toContainEqual(['alderNow']);
  });
  it('has min below max on every numeric field', () => {
    for (const f of [...FIELDS, ...HOME_FIELDS]) if ('min' in f) expect(f.min < f.max).toBe(true);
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
    expect(fieldError(FIELD_BY_KEY.get('depotLager')!, 0.6)).toBeNull();
    expect(fieldError(FIELD_BY_KEY.get('depotLager')!, 1.2)).toBe('max');
    expect(fieldError(FIELD_BY_KEY.get('birthDate')!, '1990-02-30')).toBe('type');
    expect(fieldError(FIELD_BY_KEY.get('birthDate')!, '1850-01-01')).toBe('min');
    expect(fieldError(HOME_FIELD_BY_KEY.get('buyDate')!, '2028-03-01')).toBeNull();
  });
  it('tolerates float noise from the % conversion at a bound', () => {
    // 7 / 100 = 0.07000000000000001 in floating point
    expect(fieldError({ ...numField('eqReturn'), max: 0.07 }, 7 / 100)).toBeNull();
  });
});

describe('cross-field checks', () => {
  it('refuses a plan that ends before it starts, or a birth after today', () => {
    // born 1 January 1997, plan starts 1 January 2027: 30 today
    expect(crossChecks({ ...D, endAge: 30, retireAge: 30 })[0]).toMatchObject({ level: 'error', keys: ['endAge', 'birthDate'] });
    expect(crossChecks({ ...D, endAge: 31, retireAge: 31 }).filter(i => i.level === 'error')).toEqual([]);
    expect(crossChecks({ ...D, birthDate: '2027-01-02' })[0]).toMatchObject({ level: 'error', keys: ['birthDate'] });
  });
  it('warns about a purchase or sale outside the plan dates', () => {
    // the plan runs from 1 January 2027 to 31 December 2087, the year you turn 90
    expect(keysOf(withHome({ buyDate: '2026-12-31' }))).toEqual([['homes.0.buyDate']]);
    expect(keysOf(withHome({ buyDate: '2027-01-01' }))).toEqual([]);
    expect(keysOf(withHome({ buyDate: '2087-12-31' }))).toEqual([]);
    expect(keysOf(withHome({ buyDate: '2088-01-01' }))).toEqual([['homes.0.buyDate']]);
    expect(keysOf(withHome({ buyDate: '2026-01-01', ownedNow: true }))).toEqual([]);
    expect(keysOf(withHome({ sell: true, sellDate: '2028-03-01', buyDate: '2028-03-01' }))).toEqual([['homes.0.sellDate']]);
    expect(keysOf(withHome({ sell: true, sellDate: '2028-03-02', buyDate: '2028-03-01' }))).toEqual([]);
    expect(keysOf(withHome({ sell: true, sellDate: '2090-01-01' }))).toEqual([['homes.0.sellDate']]);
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
  it('Danish rules and terms only for a Danish home', () => {
    // a Spanish home with 3% down: no udbetaling rule; its loan is a mortgage, not a realkredit loan
    expect(keysOf(withHome({ country: 'es', downPct: 0.03, mortgagePct: 0.8 }))).toEqual([]);
    const msgs = crossChecks(withHome({ country: 'es', downPct: 0.3, mortgagePct: 0.8, ioYears: 30, mortgageTerm: 30 })).map(m => m.msg).join(' ');
    expect(msgs).toMatch(/mortgage/);
    expect(msgs).not.toMatch(/realkredit|udbetaling/i);
  });
  it('names the home in its messages', () => {
    expect(crossChecks(withHome({ name: 'Cabin', buyDate: '2000-01-01' }))[0].msg).toMatch(/^Cabin: /);
  });
});

describe('sanitizing saved inputs', () => {
  it('keeps valid values, replaces invalid ones with defaults and drops unknown keys', () => {
    const s = sanitizeInputs({ salary: 700000, retireAge: '60', taxSystem: 'flat', bogus: 1, homes: [{ name: 'Flat', downPct: 3, price: 2e6, extra: 1 }, 'junk'] }, D);
    expect(s.salary).toBe(700000);
    expect(s.homes).toHaveLength(2);
    // homes saved without a country are in the country you live in
    expect(s.homes[0]).toEqual({ ...HOME_DEFAULTS, id: 'h1', country: 'flat', name: 'Flat', price: 2e6 });
    expect(s.homes[1]).toEqual({ ...HOME_DEFAULTS, id: 'h2', country: 'flat', name: 'Home 2' });
    expect(s.retireAge).toBe(D.retireAge);
    expect(s.taxSystem).toBe('flat');
    expect('bogus' in s).toBe(false);
  });
  it('falls back to the default birth date and end age when the saved ones cannot run', () => {
    const s = sanitizeInputs({ birthDate: '1920-01-01', endAge: 90 }, D);
    expect([s.birthDate, s.endAge]).toEqual([D.birthDate, D.endAge]);
  });
  it('takes the start date given and migrates the old start year and age', () => {
    const s = sanitizeInputs({ startDate: '2026-12-05', startYear: 2027, startAge: 30 }, D);
    expect([s.startDate, s.birthDate]).toEqual(['2026-12-05', '1997-01-01']);
  });
  it('migrates the old single purchase', () => {
    const s = sanitizeInputs({ buy: true, buyYear: 2027, startYear: 2027, price: 2e6, downPct: 0.1 }, D);
    expect(s.homes).toEqual([{ ...HOME_DEFAULTS, id: 'h1', name: 'Home 1', buyDate: '2027-01-01', price: 2e6, downPct: 0.1 }]);
    expect(sanitizeInputs({ buy: false }, D).homes).toEqual([]);
  });
  it('returns defaults for garbage', () => {
    // the defaults, with ids for their homes and work changes
    const withIds = { ...D, homes: D.homes.map((h, i) => ({ ...h, id: `h${i + 1}` })), career: D.career.map((c, i) => ({ ...c, id: `c${i + 1}` })) };
    expect(sanitizeInputs(null, D)).toEqual(withIds);
    expect(sanitizeInputs('x', D)).toEqual(withIds);
  });
  it('gives every home and work change an id unique in its list, keeping valid ones', () => {
    const s = sanitizeInputs({ homes: [{ name: 'A', id: 'h2' }, { name: 'B' }, { name: 'C', id: 'h2' }, { name: 'D', id: 'bad id!' }], career: [{ kind: 'job' }] }, D);
    expect(s.homes.map(h => h.id)).toEqual(['h2', 'h1', 'h3', 'h4']);
    expect(s.career.map(c => c.id)).toEqual(['c1']);
    // the same saved inputs get the same ids
    expect(sanitizeInputs({ homes: [{ name: 'A' }] }, D).homes[0].id).toBe(sanitizeInputs({ homes: [{ name: 'A' }] }, D).homes[0].id);
  });
});

describe('dates', () => {
  it('read day first, with dots, dashes or slashes, or as ISO', () => {
    expect(parseDate('1.3.2028')).toBe('2028-03-01');
    expect(parseDate(' 01-03-2028 ')).toBe('2028-03-01');
    expect(parseDate('01/03/2028')).toBe('2028-03-01');
    expect(parseDate('2028-03-01')).toBe('2028-03-01');
    expect(parseDate('29.02.2028')).toBe('2028-02-29');
  });
  it('refuse impossible or ambiguous dates', () => {
    expect(parseDate('29.02.2027')).toBeNull();
    expect(parseDate('31.04.2028')).toBeNull();
    expect(parseDate('1.3.28')).toBeNull();
    expect(parseDate('March 2028')).toBeNull();
  });
  it('show as dd.mm.yyyy', () => {
    expect(fmtDate('2028-03-01')).toBe('01.03.2028');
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
    expect(fmtMoney(1.49e6 * 7.46, 'EUR', 7.46)).toBe('1,49 M €');
    expect(fmtMoney(26.4e6, 'DKK', 7.46)).toBe('26,4 M kr');
    expect(fmtMoney(640e3 * 7.46, 'EUR', 7.46)).toBe('640 k €');
    expect(fmtMoney(-365e3 * 7.46, 'EUR', 7.46)).toBe('−365 k €');
    expect(fmtMoney(-0.2, 'EUR', 7.46)).toBe('0 €');
    expect(fmtMoney(500 * 7.46, 'EUR', 7.46)).toBe('500 €');
  });
});

describe('breaks and job changes in the form', () => {
  const C0 = { ...D, startDate: '2027-01-01', birthDate: '1997-01-01', career: [] };
  it('a new break comes three years out, a job change right after it starts when the break ends', () => {
    const b = newCareerStep(C0, 'break');
    expect([b.kind, b.from, b.to, b.after]).toEqual(['break', '2030-01-01', '2031-01-01', 'continue']);
    const j = newCareerStep({ ...C0, career: [b] }, 'job');
    expect([j.kind, j.from, j.salaryFrom, j.growth]).toEqual(['job', '2031-01-01', 'continue', C0.salaryGrowth]);
    expect(crossChecks({ ...C0, career: [b, j] })).toEqual([]);
  });
  it('warns about steps the model ignores', () => {
    const b = { ...newCareerStep(C0, 'break'), to: '2029-01-01' };
    expect(crossChecks({ ...C0, career: [b] }).map(i => i.keys)).toEqual([['career.0.to']]);
    const late = { ...newCareerStep(C0, 'job'), from: '2070-01-01' };
    expect(crossChecks({ ...C0, career: [late] }).map(i => i.keys)).toEqual([['career.0.from']]);
  });
  it('sanitizes saved steps and keeps old saves without any', () => {
    const s = sanitizeInputs({ career: [{ kind: 'job', from: '2031-01-01', growth: 9 }, 'junk'] }, D);
    expect(s.career.length).toBe(2);
    expect(s.career[0]).toMatchObject({ kind: 'job', name: 'New job', from: '2031-01-01', growth: CAREER_DEFAULTS.growth });
    expect(sanitizeInputs({ salary: 1 }, D).career).toEqual([]);
  });
});


describe('country cards', () => {
  it('summarises each country in one line, in European format', async () => {
    const { countrySummary } = await import('../src/ui/schema');
    const I = { ...EXAMPLE_DEFAULTS, kommune: 0.2505, kirke: 0.0087, esRegion: 'catalonia' as const, usStateTax: 0.05, usPropertyTax: 0.012, usdDkk: 6.4, chMultiplier: 2.14, chfDkk: 8 };
    expect(countrySummary('dk', I)).toBe('municipal 25,05%, church 0,87%');
    expect(countrySummary('es', I)).toBe('Catalonia');
    expect(countrySummary('us', I)).toBe('state 5%, property 1,2%, 6,4 kr per $');
    expect(countrySummary('ch', I)).toBe('Steuerfuss 2,14, 8 kr per CHF');
  });
});
