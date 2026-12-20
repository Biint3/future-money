// Field schema for the input form: labels, units, groups and validation bounds.
// Pure (no DOM) so the bounds and cross-field checks are unit-tested.
// Bounds are in engine units: DKK for money, decimals for percentages.
import { CAREER_DEFAULTS, DEFAULTS, HOME_DEFAULTS, THING_DEFAULTS, TAX_SYSTEM_NAMES, ageOn, birthday, dayOf, isIsoDate, isoOf, migrateInputs, partnerWork, planEnd, stepIgnored, ymd, type CareerStep, type Home, type Inputs, type TaxSystemId, type Thing } from '../engine';
import { fmtDate, fmtDecimal } from './format';

type KeysOfType<T, V> = { [K in keyof T]-?: T[K] extends V ? K : never }[keyof T];

/** int: whole number; money: DKK shown in the chosen currency; pct: decimal shown ×100; num: plain decimal. */
export type NumKind = 'int' | 'money' | 'pct' | 'num';

/** A field of an object of type T. `label` and `show` may depend on the object (used for homes). */
interface Base<T> { label: string | ((o: T) => string); show?: (o: T) => boolean; /** a line under the control; '' hides it */ help?: string | ((o: T) => string); /** a setting of this country's rules: shown in its card */ country?: TaxSystemId }
export interface NumField<T = Inputs> extends Base<T> {
  key: KeysOfType<T, number>; kind: NumKind; min: number; max: number;
  /** drawn as a slider in steps of `step` (engine units), with `text` saying what the value means */
  slider?: { step: number; text: (v: number, o: T) => string };
}
export interface BoolField<T = Inputs> extends Base<T> { key: KeysOfType<T, boolean>; kind: 'bool' }
export interface SelField<T = Inputs> extends Base<T> { key: KeysOfType<T, string>; kind: 'sel'; options: ReadonlyArray<readonly [string, string | ((o: T) => string)]> }
export interface TextField<T = Inputs> extends Base<T> { key: KeysOfType<T, string>; kind: 'text'; maxLength: number }
/** A calendar date, stored as ISO 'YYYY-MM-DD' and typed as dd.mm.yyyy. */
export interface DateField<T = Inputs> extends Base<T> { key: KeysOfType<T, string>; kind: 'date'; min: string; max: string }
export type Field<T = Inputs> = NumField<T> | BoolField<T> | SelField<T> | TextField<T> | DateField<T>;
export interface FieldGroup {
  title: string; open: boolean; fields: Field[];
  /** render the homes list after the fields */ homes?: boolean;
  /** render the breaks and job changes after the fields */ career?: boolean;
  /** render the partner's breaks and job changes after the fields */ partnerCareer?: boolean;
  /** render the children's dates of birth after the fields */ children?: boolean;
  /** render the things you own after the fields */ things?: boolean;
  /** a line of text under the title */ note?: (I: Inputs) => string;
}

export const labelOf = <T>(f: Field<T>, o: T): string => (typeof f.label === 'function' ? f.label(o) : f.label);
export const helpOf = <T>(f: Field<T>, o: T): string => (typeof f.help === 'function' ? f.help(o) : f.help ?? '');
export const shown = <T>(f: Field<T>, o: T): boolean => !f.show || f.show(o);
/** A choice's options as shown for these inputs (some name the countries in the plan). */
export const optionsOf = <T>(f: SelField<T>, o: T): [string, string][] => f.options.map(([v, n]) => [v, typeof n === 'function' ? n(o) : n]);

const M = 1e6;
const num = (key: KeysOfType<Inputs, number>, label: NumField['label'], kind: NumKind, min: number, max: number, show?: (I: Inputs) => boolean): NumField => ({ key, label, kind, min, max, show });
const bool = (key: KeysOfType<Inputs, boolean>, label: string): BoolField => ({ key, label, kind: 'bool' });
const DATE_MIN = '1900-01-01', DATE_MAX = '2199-12-31';
/** What being married changes, for the countries you live in. */
function marriedHelp(I: Inputs): string {
  const c = countriesLivedIn(I);
  const parts = [
    c.has('dk') ? 'Denmark: an unused personfradrag (personal allowance) passes to your spouse, and your net capital income is taken together, so the interest on a shared loan is deducted by whoever earns. Unmarried, each of you is taxed alone.' : '',
    c.has('es') ? 'Spain: a joint return (tributación conjunta) in the years it costs less: your incomes on one scale, one mínimo and 3.400 € off. It pays when one of you earns little.' : '',
    c.has('ch') ? 'Switzerland: one return for the two of you, on the married tariffs, with the two-earner deduction; wealth on the married tariff (161.000 CHF free). With two similar incomes it is often more than two singles pay. Separate taxation of spouses, law from 2032, is not modelled yet.' : '',
    c.has('us') ? 'United States: married filing jointly: wider brackets, a 32.200 $ standard deduction, and 500.000 $ of a home sale\'s gain free.' : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' ') : 'Under the other country\'s plain rates, being married changes nothing.';
}
/** With a partner: already living together today (the moving-in date is today or before). */
export const livingTogetherNow = (I: Inputs): boolean => !isIsoDate(I.partnerFrom) || I.partnerFrom <= I.startDate;

/** The tax-advantaged account of a country, with a gloss, or null if it has none. */
export const wrapperLabel = (id: TaxSystemId): string | null =>
  ({ dk: 'ASK (aktiesparekonto, share savings account)', us: 'Roth IRA', flat: 'Tax-advantaged account' } as Partial<Record<TaxSystemId, string>>)[id] ?? null;
/** Short name of the account series in charts and tables: the one wrapper the plan uses, or a general name. */
export function wrapperShort(I: Inputs): string {
  const names = new Set([...countriesInUse(I)].filter(id => I.taxSystem === id || I.career.some(c => c.kind !== 'break' && c.country === id)).map(id => (id === 'dk' ? 'ASK' : wrapperLabel(id))).filter(Boolean));
  return names.size === 1 ? [...names][0]! : 'Tax-advantaged account';
}
/** The public pension's local name, as a gloss. */
const STATE_PENSION: Partial<Record<TaxSystemId, string>> = { dk: 'folkepension', es: 'pensión de jubilación', us: 'Social Security', ch: 'AHV' };

/** Countries whose rules the plan uses: where you live, move or work, and where your homes are. */
export const countriesInUse = (I: Inputs): Set<TaxSystemId> =>
  new Set<TaxSystemId>([I.taxSystem, ...I.career.filter(c => c.kind !== 'break' && c.country).map(c => c.country as TaxSystemId), ...I.homes.map(h => h.country)]);
/** Countries you live or work in at some point (homes excluded). */
export const countriesLivedIn = (I: Inputs): Set<TaxSystemId> =>
  new Set<TaxSystemId>([I.taxSystem, ...I.career.filter(c => c.kind !== 'break' && c.country).map(c => c.country as TaxSystemId)]);
/** Shows a country's settings only when the plan uses that country (`live`: only if you live there). */
const inUse = <F extends Field>(id: TaxSystemId, f: F, live = false): F => ({ ...f, country: id, show: (I: Inputs) => (live ? countriesLivedIn(I) : countriesInUse(I)).has(id) });

/** The country you work in abroad (the first one in the plan), and today's country as an adjective. */
const abroadName = (I: Inputs): string => { const c = [...countriesLivedIn(I)].find(x => x !== I.taxSystem); return c ? COUNTRY_SHORT[c] ?? 'that country' : 'that country'; };
const homeAdj = (I: Inputs): string => HOME_ADJ[I.taxSystem] ?? 'home';
const ADJ_ABROAD = (I: Inputs): string => { const c = [...countriesLivedIn(I)].find(x => x !== I.taxSystem); return (c && HOME_ADJ[c]) || 'local'; };
const COUNTRY_SHORT: Partial<Record<TaxSystemId, string>> = { dk: 'Denmark', es: 'Spain', us: 'the US', ch: 'Switzerland', flat: 'that country' };
const HOME_ADJ: Partial<Record<TaxSystemId, string>> = { dk: 'Danish', es: 'Spanish', us: 'US', ch: 'Swiss' };

export const GROUPS: FieldGroup[] = [
  { title: 'Timeline', open: true, note: I => `The plan starts today, ${fmtDate(I.startDate)}: enter balances as of today. It runs to 31 December of the year you reach the last age.`, fields: [
    { key: 'birthDate', label: 'Date of birth', kind: 'date', min: DATE_MIN, max: DATE_MAX },
    num('retireAge', 'Stop working (retire) at age', 'int', 16, 110),
    num('endAge', 'Plan to age', 'int', 17, 110),
    { ...num('goal', 'Net worth goal', 'money', 0, 1000 * M), help: '0 means 1 M€. In today\'s money when results are shown in today\'s money.' },
    { ...num('goalAge', 'Reach the goal by age', 'int', 0, 110), help: 'Optional (0: none). The key figures then show the chance of making it in time.' },
  ] },
  { title: 'Income & pension', open: true, career: true, fields: [
    num('salary', 'Gross salary per year today', 'money', 0, 100 * M),
    num('salaryGrowth', 'Raise per year (salary growth)', 'pct', -0.1, 0.2),
    num('pensionOwn', 'Own pension contribution', 'pct', 0, 0.5),
    num('pensionEmployer', 'Employer pension contribution', 'pct', 0, 0.5),
    num('payoutAge', 'Pension payout starts at age', 'int', 40, 100),
    num('payoutYears', 'Payout period (years)', 'int', 1, 50),
    { key: 'pensionScheme', label: 'Pension scheme (Denmark)', kind: 'sel', show: I => countriesLivedIn(I).has('dk') || I.pensionScheme === '53a', options: [
      ['ordinary', 'Ordinary'],
      ['53a', '§ 53 A'],
    ], help: I => (I.pensionScheme === '53a' ? PENSION_53A_HELP : 'Ordinary: contributions lower your income tax now; returns pay 15,3% PAL-skat (pension return tax); payouts are taxed. § 53 A: no deduction, payouts tax-free.') },
    { key: 'take53', label: 'How your § 53 A pension pays out', kind: 'sel', show: I => I.pensionScheme === '53a' && countriesLivedIn(I).has('dk'), options: [
      ['payout', 'In instalments'],
      ['move', 'All before moving abroad'],
      ['date', 'All on a date'],
    ], help: I => I.take53 === 'payout' ? 'Over the payout period from the payout age. Tax-free in Denmark; living abroad, that country taxes the payouts (Spain: as income). Or take it all out at once, before moving abroad or on a date.'
      : `All at once, invested in your investment account at its value, so later gains count from there and are taxed like any investment where you live. ${I.take53 === 'move'
        ? 'Taken out while you still live in Denmark: tax-free there, and before Spain could tax it. Nothing happens if the plan never moves abroad.'
        : 'Tax-free while you live in Denmark; on a date when you live abroad, that country taxes it as a payout.'} Check that your contract allows a full payout, and its fees. Spain has no pension plan that takes a lump sum (contributions are capped at 1.500 € a year).` },
    { key: 'take53Date', label: 'Take the § 53 A pension out on', kind: 'date', min: DATE_MIN, max: DATE_MAX, show: I => I.pensionScheme === '53a' && I.take53 === 'date' },
    { key: 'abroadPension', label: I => `Your pension while working in ${abroadName(I)}`, kind: 'sel', show: I => [...countriesLivedIn(I)].some(c => c !== I.taxSystem), options: [
      ['salary', 'No pension plan: paid as salary'],
      ['local', I => `A ${ADJ_ABROAD(I)} company pension plan`],
      ['home', I => `Still employed by a ${homeAdj(I)} company`],
    ], help: I => I.abroadPension === 'salary'
      ? `Most common in Spain: your employer there pays no pension. The pension contributions you and your employer pay today are paid to you as salary instead, so the plan assumes the same total pay: if your job there pays less, enter it as a job change.`
      : I.abroadPension === 'local'
        ? 'A separate pension from your employer there. In Spain: its returns are not taxed and it is exempt from wealth tax, but it takes at most 10.000 € a year, yours and your employer\'s together (the rest is paid as salary). It pays out over the same payout period, taxed as income where you live.'
        : `Only when your employer at home keeps you on (working remotely, or posted abroad): it keeps paying into your ${homeAdj(I)} pension${I.pensionScheme === '53a' ? ' (what a § 53 A scheme is for)' : ', if your pension company agrees'}. The country you live in taxes your salary; the plan does not check whether it lets you deduct contributions to a foreign scheme.` },
    { key: 'pensionPayout', label: 'Pension paid out as (Denmark; above 68.700 kr a year goes to livrente either way)', kind: 'sel', show: I => countriesLivedIn(I).has('dk') && ordinaryPart(I), options: [['rate', 'Ratepension (instalments over the payout period)'], ['life', 'Livrente (life annuity, for life)']] },
    num('alderYearly', 'Of your own contribution, into aldersopsparing (age savings) a year: no deduction, tax-free payout, limit 9.900 kr', 'money', 0, M, I => countriesLivedIn(I).has('dk') && I.pensionScheme !== '53a'),
    { ...num('statePension', I => `State pension${STATE_PENSION[I.taxSystem] ? ` (${STATE_PENSION[I.taxSystem]})` : ''} per month, today's money`, 'money', 0, 100_000),
      help: I => [
        I.taxSystem === 'dk' ? `Enter the full folkepension: in 2026 the grundbeløb (basic amount) is 7.544 kr (about 1.010 €) a month. Add the pensionstillæg (supplement, up to ${I.partner ? '4.467 kr each for a couple' : '8.729 kr'}) only if you expect little other income: the plan does not test it against your income. The plan pays the share your years in Denmark earn.` : '',
        I.taxSystem !== 'es' && countriesLivedIn(I).has('es') ? "Work in Spain in the plan earns a Spanish pension on top, which the plan works out." : '',
      ].filter(Boolean).join(' ') },
    num('statePensionAge', 'State pension age', 'int', 60, 80),
    { ...num('yearsAbroad', 'Years lived outside Denmark since your 15th birthday (until today)', 'num', 0, 80, I => I.taxSystem === 'dk'), help: 'Folkepension is earned by years lived in Denmark: in full with 9/10 of the years from 15 to pension age, else in proportion. Years abroad in the plan count too.' },
  ] },
  { title: 'Partner', open: false, partnerCareer: true, note: I => !I.partner ? 'Living with a partner, now or from a date: their income, costs and pension join the plan.'
    : `${livingTogetherNow(I) ? 'You live together' : `From ${fmtDate(I.partnerFrom)} you live together`}: your partner's salary, pension and taxes join the plan, and so do their own living costs below. Rent, homes, children and savings are the household's, shared by the two of you. Their job runs from today until their retirement age, with any breaks and job changes you add below.`, fields: [
    bool('partner', 'I live with a partner, or will'),
    { key: 'partnerFrom', label: 'Living together from (a date before today: you already do)', kind: 'date', min: DATE_MIN, max: DATE_MAX, show: I => I.partner,
      help: I => livingTogetherNow(I) ? '' : 'Until then the plan is yours alone: your costs and your rent. From that day your partner\'s income, costs and savings join, and the rent becomes the one you pay together (under Housing).' },
    { key: 'partnerBirth', label: "Partner's date of birth", kind: 'date', min: DATE_MIN, max: DATE_MAX, show: I => I.partner },
    num('partnerSalary', "Partner's gross salary per year today", 'money', 0, 100 * M, I => I.partner),
    num('partnerGrowth', "Partner's raise per year", 'pct', -0.1, 0.3, I => I.partner),
    num('partnerPensionOwn', "Partner's own pension contribution", 'pct', 0, 0.5, I => I.partner),
    num('partnerPensionEmployer', "Partner's employer pension contribution", 'pct', 0, 0.5, I => I.partner),
    num('partnerRetireAge', "Partner's retirement age", 'int', 30, 100, I => I.partner),
    num('partnerPension', "Partner's pension savings today", 'money', 0, 1000 * M, I => I.partner),
    { ...num('partnerStatePension', "Partner's state pension per month (today's money)", 'money', 0, M, I => I.partner),
      help: I => [
        countriesLivedIn(I).has('dk') ? 'Folkepension for a couple, married or not: the grundbeløb (basic amount) is the same, 7.544 kr a month; the pensionstillæg (supplement) is at most 4.467 kr each, not 8.729 kr.' : '',
        countriesLivedIn(I).has('ch') && I.married ? 'AHV: a married couple\'s two pensions together are at most 150% of the highest single pension, 3.780 CHF a month in 2026.' : '',
      ].filter(Boolean).join(' ') },
    { ...num('partnerLiving', "Partner's own living costs per month (excl. housing)", 'money', 0, M, I => I.partner),
      help: 'What they spend on themselves: food, transport, phone, clothes. Your own costs stay under Spending; rent and homes are shared, so they are not counted twice. Living together is cheaper than living apart: a second adult usually adds about half of what one person living alone spends.' },
    num('partnerYearly', "Partner's yearly costs (travel, sport)", 'money', 0, 10 * M, I => I.partner),
    { ...num('partnerSavings', I => livingTogetherNow(I) ? "Partner's savings today, if not in the balances under Savings" : 'Savings your partner brings when you move in', 'money', 0, 1000 * M, I => I.partner),
      help: 'Cash and investments, added to the household\'s cash (invested from there as your plan invests). Their pension savings are entered above.' },
    { ...bool('married', 'Married (or in a registered partnership)'), show: I => I.partner, help: I => marriedHelp(I) },
  ] },
  { title: 'Housing', open: false, homes: true, fields: [
    num('rent', I => (I.partner && !livingTogetherNow(I) ? 'Rent + utilities per month while not living in a home you own, until you live together' : 'Rent + utilities per month while not living in a home you own'), 'money', 0, M),
    { ...num('rentTogether', 'Rent + utilities per month once you live together (in no home you own)', 'money', 0, M, I => I.partner && !livingTogetherNow(I)),
      help: 'The rent of the home you share: paid once by the household, not by each of you.' },
  ] },
  { title: 'Spending', open: true, children: true, note: I => (I.partner ? "With a partner: these are your own costs. Your partner's are under Partner; housing and children's costs are the household's." : ''), fields: [
    num('living', I => (I.partner ? 'Your own living costs per month (excl. housing)' : 'Living costs per month (excl. housing)'), 'money', 0, M),
    num('yearly', I => (I.partner ? 'Your yearly costs (travel, sport)' : 'Yearly costs (travel, sport)'), 'money', 0, 10 * M),
    num('retireSpend', 'Spending in retirement vs. now', 'pct', 0, 2),
    { key: 'spendRule', label: 'In retirement, when markets fall', kind: 'sel', options: [
      ['fixed', 'Keep spending as planned'],
      ['guardrails', 'Cut back in bad years (guardrails)'],
    ], help: 'Guardrails: each 1 January in retirement, if your investments (ASK and investment account) are more than 20% below the expected path, living and yearly costs drop 10% that year, down to the floor below. They go back up once investments are within 10% again.' },
    { ...num('spendFloor', 'Never cut below (share of planned retirement living costs)', 'pct', 0.3, 1, I => I.spendRule === 'guardrails'), help: '80% means at most a 20% cut. Housing costs and taxes are never cut.' },
    num('childCost', 'Extra costs per child per month, until 18', 'money', 0, M, I => (I.children ?? []).length > 0),
    { key: 'childBenefit', label: 'Børne- og ungeydelse (child benefit) you receive', kind: 'sel', show: I => (I.children ?? []).length > 0 && countriesLivedIn(I).has('dk'), options: [['full', 'All of it'], ['half', 'Half (shared with the other parent)'], ['none', 'None']] },
  ] },
  { title: 'Savings & investing', open: true, things: true, fields: [
    num('cash', 'Cash today', 'money', 0, 1000 * M),
    { ...num('ask', I => `${wrapperLabel(I.taxSystem) ?? 'Tax-advantaged account'} today`, 'money', 0, 1000 * M, I => !!wrapperLabel(I.taxSystem) || I.ask > 0),
      help: I => (I.taxSystem === 'dk' ? ASK_CAP_PENDING : '') },
    { ...num('depot', 'Investment account today', 'money', 0, 1000 * M), help: I => `Shares and funds outside ${wrapperLabel(I.taxSystem) ? `the ${wrapperShort(I)} and ` : ''}the pension${countriesLivedIn(I).has('dk') ? ' (in Denmark: an almindeligt depot, frie midler)' : ''}.` },
    num('pension', 'Pension savings today', 'money', 0, 1000 * M),
    num('ordinaryNow', 'Of which in an ordinary scheme (from before § 53 A)', 'money', 0, 1000 * M, I => I.pensionScheme === '53a'),
    num('alderNow', 'Of which in aldersopsparing (age savings)', 'money', 0, 1000 * M, I => (countriesLivedIn(I).has('dk') && ordinaryPart(I)) || I.alderNow > 0),
    num('invest', 'Monthly investing', 'money', 0, M),
    num('investGrowth', 'Increase in monthly investing per year', 'pct', -0.2, 0.5),
    { ...num('bufferMonths', 'Cash buffer (months of spending)', 'num', 0, 60), help: 'Kept in retirement too: investments are sold to refill it (investment account first, then ASK).' },
    bool('sweep', 'Invest cash above the buffer'),
    { ...bool('fillAsk', 'Each year, move the investment account into the ASK while it has room'), show: I => countriesLivedIn(I).has('dk'),
      help: 'Today and each 1 January, while you live in Denmark. The shares are sold, so a gain on them is taxed that year; in the ASK the gains are taxed at 17%.' },
    { ...num('depotLager', I => (countriesLivedIn(I).has('dk') ? 'Investment account: how its gains are taxed (Denmark)' : 'Investment account: how its gains are taxed'), 'pct', 0, 1, I => countriesLivedIn(I).has('dk') || countriesLivedIn(I).has('flat')),
      slider: { step: 0.05, text: (v, I) => { const y = Math.round(v * 100), dk = countriesLivedIn(I).has('dk'); return `${y}% yearly on gains (ETFs${dk ? ', lagerbeskatning' : ''})\n${100 - y}% when sold (shares${dk ? ', realisation' : ''})`; } },
      help: 'Set it to the mix you hold. ETFs and accumulating funds are taxed each year on their gains, sold or not; shares and distributing funds only when sold. Deposits and sales are split the same way.' },
    // only when the plan moves away from Denmark
    { ...bool('exitDefer', 'Moving away from Denmark: defer the exit tax on shares (henstand: interest-free, repaid as you sell them)'), show: I => countriesLivedIn(I).has('dk') && countriesLivedIn(I).size > 1 },
  ] },
  { title: 'Markets', open: false, fields: [
    num('inflation', 'Inflation', 'pct', -0.05, 0.2),
    num('eqReturn', 'Stock return per year', 'pct', -0.1, 0.3),
    num('eqVol', 'Stock volatility', 'pct', 0, 1),
    num('penReturn', 'Pension return per year', 'pct', -0.1, 0.3),
    num('penVol', 'Pension volatility', 'pct', 0, 1),
    num('cashRate', 'Cash interest', 'pct', -0.05, 0.2),
    num('swr', 'Safe withdrawal rate', 'pct', 0.005, 0.2),
    num('retCorr', 'Stock–pension return correlation (−1 to 1)', 'num', -1, 1),
    num('homeVol', 'Home price volatility', 'pct', 0, 0.5),
    num('homeCorr', 'Home price–stock correlation (−1 to 1)', 'num', -1, 1),
    num('rateVol', 'Variable mortgage rates: spread at each reset (pp)', 'pct', 0, 0.05),
    num('eurDkk', 'DKK per €', 'num', 1, 20),
  ] },
  { title: 'Tax', open: false, note: () => 'One card per country your plan uses: where you live, move to or own a home. Thresholds and brackets move each year by the indexation below (Spain\'s by its own rate, in its card).', fields: [
    num('thresholdIndex', 'Yearly indexation of tax thresholds', 'pct', -0.05, 0.2),
    inUse('dk', num('kommune', 'Kommuneskat (municipal tax)', 'pct', 0, 0.4), true),
    inUse('dk', num('kirke', 'Kirkeskat (church tax; 0 if not a member)', 'pct', 0, 0.03), true),
    inUse('es', { key: 'esRegion', label: 'Region (comunidad autónoma): sets the income tax scale and transfer tax', kind: 'sel', options: [['madrid', 'Madrid'], ['catalonia', 'Catalonia'], ['other', 'Other region (state scale used for both halves)']] }),
    { ...inUse('es', bool('esPensionWealth', 'Wealth tax: count your Danish pension'), true), show: I => countriesLivedIn(I).has('es') && I.taxSystem !== 'es', help: 'Only Spanish pension plans are exempt; Spain\'s tax authority (DGT) has ruled that foreign schemes are not. No ruling on Danish ones: counting it is the cautious reading.' },
    { ...inUse('es', { key: 'esFreePayout', label: 'Aldersopsparing and § 53 A payouts in Spain', kind: 'sel', options: [['all', 'Taxed in full as income (cautious)'], ['gain', 'Only their growth, as savings income']] }, true), show: I => countriesLivedIn(I).has('es') && I.taxSystem === 'dk' && (I.pensionScheme === '53a' || I.alderNow > 0 || (I.alderYearly ?? 0) > 0), help: 'Tax-free in Denmark; Spain has no ruling on them. Its rulings on other Nordic pensions tax the whole payout as income.' },
    { ...inUse('es', num('esIndex', "Spain: yearly rise of its tax brackets and allowances", 'pct', -0.05, 0.2), true),
      help: "Spain does not index its income or wealth tax thresholds by law: they last rose in 2015 (income tax) and 2011 (wealth tax). 0% keeps them at 2026 levels, so inflation pushes you into higher brackets. Social security limits rise every year by law whatever you enter." },
    { ...bool('palExemptAbroad', 'Living abroad: exempt from PAL-skat on your Danish pension (apply with form 07.058)'), show: I => I.taxSystem === 'dk' && countriesLivedIn(I).size > 1 && [...countriesLivedIn(I)].some(c => c !== 'dk') },
    inUse('us', num('usStateTax', 'State income tax (flat, on taxable income)', 'pct', 0, 0.15), true),
    inUse('us', num('usPropertyTax', 'Property tax per year (of value)', 'pct', 0, 0.05)),
    inUse('us', num('usdDkk', 'DKK per US$', 'num', 1, 20)),
    inUse('ch', num('chMultiplier', 'Canton + municipality Steuerfuss (tax multiplier; city of Zürich 2,14)', 'num', 0.5, 4), true),
    inUse('ch', num('chfDkk', 'DKK per Swiss franc (CHF)', 'num', 1, 20)),
    inUse('flat', num('flatIncome', 'Tax on income, incl. social contributions', 'pct', 0, 0.9)),
    inUse('flat', num('flatGains', 'Tax on investment gains (when sold)', 'pct', 0, 0.9)),
    inUse('flat', num('flatProperty', 'Property tax per year (of value)', 'pct', 0, 0.05)),
    inUse('flat', num('flatBuyCost', 'Buying costs (of price)', 'pct', 0, 0.2)),
  ] },
];

export const FIELDS: Field[] = GROUPS.flatMap(g => g.fields);

const pc = (x: number) => `${fmtDecimal(x * 100, 2)}%`;
/** The folded line of a country's card: its main settings at a glance. */
export function countrySummary(id: TaxSystemId, I: Inputs): string {
  switch (id) {
    case 'dk': return `municipal ${pc(I.kommune)}, church ${pc(I.kirke)}`;
    case 'es': return ({ madrid: 'Madrid', catalonia: 'Catalonia', other: 'other region' } as Record<string, string>)[I.esRegion] ?? '';
    case 'us': return `state ${pc(I.usStateTax)}, property ${pc(I.usPropertyTax)}, ${fmtDecimal(I.usdDkk, 2)} kr per $`;
    case 'ch': return `Steuerfuss ${fmtDecimal(I.chMultiplier, 2)}, ${fmtDecimal(I.chfDkk, 2)} kr per CHF`;
    case 'flat': return `income ${pc(I.flatIncome)}, gains ${pc(I.flatGains)}, property ${pc(I.flatProperty)}`;
  }
}
/** The ASK caps from 2027 are agreed, not law yet (see docs/RATES.md); said wherever the cap is used. */
export const ASK_CAP_PENDING = 'From 2027 the plan uses the higher deposit caps agreed in November 2026 (amounts under Rules used). They are not law yet: the bill is expected in February 2027, and until it passes the cap stays at the 2026 level.';
/** Whether part of your pension is in an ordinary scheme (all of it, unless the plan uses § 53 A). */
const ordinaryPart = (I: Inputs) => I.pensionScheme !== '53a' || (I.ordinaryNow ?? 0) > 0;
const PENSION_53A_HELP = '§ 53 A of the Pension Tax Act (pensionsbeskatningsloven), common for people who expect to retire abroad. Choose it only if your pension is set up this way (your employer and pension company must agree). No deduction on contributions; while you live in Denmark each year\'s return is taxed as capital income (up to about 42%) instead of PAL-skat; payouts are tax-free. A partner\'s pension stays ordinary.';
export const FIELD_BY_KEY = new Map<string, Field>(FIELDS.map(f => [f.key, f]));

// ---- homes ----

const hNum = (key: KeysOfType<Home, number>, label: NumField<Home>['label'], kind: NumKind, min: number, max: number, show?: (h: Home) => boolean): NumField<Home> =>
  ({ key, label, kind, min, max, show });
const bought = (h: Home) => !h.ownedNow, owned = (h: Home) => h.ownedNow;

export const HOME_USES: ReadonlyArray<readonly [Home['use'], string]> = [
  ['home', 'I live here'],
  ['holiday', 'Summer house (own use)'],
  ['rental', 'Let out all year'],
];

/** A home card's sections. The first is always open; the others fold away behind a summary line. */
export interface HomeSection { id: 'main' | 'loans' | 'running' | 'costs'; title: string; fields: Field<Home>[] }

/** Countries with tax rules, as select options. */
/** Countries for selects, by short name ("Spain", "Other country (flat rates)"). */
export const COUNTRY_OPTIONS = (): [string, string][] => Object.entries(TAX_SYSTEM_NAMES).map(([id, n]) => [id, id === 'flat' ? n : n.replace(/ \(.*\)$/, '')]);

const dkH = (h: Home) => h.country === 'dk';
const mk = (h: Home) => (dkH(h) ? 'Realkredit loan' : 'Mortgage');

export const HOME_SECTIONS: HomeSection[] = [
  { id: 'main', title: '', fields: [
    { key: 'name', label: 'Name', kind: 'text', maxLength: 40 },
    { key: 'country', label: 'Country', kind: 'sel', options: COUNTRY_OPTIONS(), help: 'Its property taxes and buying costs apply' },
    { key: 'use', label: 'Use', kind: 'sel', options: HOME_USES },
    { key: 'ownedNow', label: 'I own it today', kind: 'bool' },
    { key: 'buyDate', label: 'Purchase date (you take over the home)', kind: 'date', min: DATE_MIN, max: DATE_MAX, show: bought },
    hNum('price', h => (h.ownedNow ? 'Value today' : "Price (today's money)"), 'money', 0, 1000 * M),
    hNum('downPct', h => (dkH(h) ? 'Down payment (udbetaling)' : 'Down payment'), 'pct', 0, 1, bought),
    hNum('appreciation', 'Home price growth per year', 'pct', -0.1, 0.2),
    hNum('rentIncome', 'Rent received per month', 'money', 0, M, h => h.use === 'rental'),
    { key: 'sell', label: 'Sell it', kind: 'bool' },
    { key: 'sellDate', label: 'Sale date', kind: 'date', min: DATE_MIN, max: DATE_MAX, show: h => h.sell },
  ] },
  { id: 'loans', title: 'Loans', fields: [
    hNum('mortgagePct', h => (dkH(h) ? 'Realkredit loan (mortgage credit), share of price' : 'Mortgage, share of price'), 'pct', 0, 1, bought),
    hNum('mortgageDebt', h => `${mk(h)} outstanding`, 'money', 0, 1000 * M, owned),
    { key: 'rateType', label: h => `${mk(h)} rate`, kind: 'sel', options: [['fixed', 'Fixed for the whole term'], ['variable', 'Variable: resets every few years (F1, F3, F5)']] },
    hNum('mortgageRate', h => `${mk(h)} interest${h.rateType === 'variable' ? ' now' : ''}`, 'pct', -0.01, 0.2),
    hNum('resetYears', 'Rate resets every (years)', 'int', 1, 10, h => h.rateType === 'variable'),
    hNum('rateLater', 'Expected rate after each reset', 'pct', -0.01, 0.2, h => h.rateType === 'variable'),
    hNum('bidrag', h => (dkH(h) ? 'Bidragssats (lender margin)' : 'Lender margin on top of the rate'), 'pct', 0, 0.03),
    hNum('mortgageTerm', h => `${mk(h)} ${h.ownedNow ? 'years left' : 'term (years)'}`, 'int', 1, 40),
    hNum('ioYears', h => (h.ownedNow ? 'Interest-only years left' : 'Interest-only years'), 'int', 0, 40),
    { key: 'refi', label: h => (dkH(h) ? 'Refinance (omlægning) on a date' : 'Refinance on a date'), kind: 'bool' },
    { key: 'refiDate', label: 'Refinance on', kind: 'date', min: DATE_MIN, max: DATE_MAX, show: h => h.refi },
    hNum('refiRate', 'New fixed rate', 'pct', -0.01, 0.2, h => h.refi),
    hNum('refiCost', "Refinancing costs (fees, today's money)", 'money', 0, 10 * M, h => h.refi),
    hNum('bankDebt', 'Bank loan outstanding', 'money', 0, 1000 * M, owned),
    hNum('bankRate', 'Bank loan interest', 'pct', 0, 0.3),
    hNum('bankTerm', h => (h.ownedNow ? 'Bank loan years left' : 'Bank loan term (years)'), 'int', 1, 40),
  ] },
  { id: 'running', title: 'Running costs', fields: [
    { ...hNum('ownerCosts', h => (dkH(h) ? 'Fællesudgifter (association charges) + insurance per month' : 'Association charges + insurance per month'), 'money', 0, M), help: h => (dkH(h) ? "From a sales prospectus: the ejerudgift's fællesudgifter (and rottebekæmpelse, renovation) a year ÷ 12, plus your insurance. Its property taxes go in the fields below." : '') },
    hNum('utilities', 'Utilities per month', 'money', 0, M),
    hNum('maintenance', 'Maintenance per year (of value)', 'pct', 0, 0.1),
    { ...hNum('evsYear', 'Ejendomsværdiskat (property value tax) per year, from the sales prospectus', 'money', 0, 10 * M, h => dkH(h) && h.use !== 'rental'), help: 'As the prospectus gives it (ejerudgift, 1. år). Leave 0 to work it out from the price: 0,51% of 80% of it, more above the threshold. The prospectus uses the public valuation, often well below the price.' },
    { ...hNum('grundYear', 'Grundskyld (land tax) per year, from the sales prospectus', 'money', 0, 10 * M, dkH), help: 'Leave 0 to work it out from the land share and the municipality\'s rate below.' },
    hNum('landShare', 'Land share of value', 'pct', 0, 1, h => dkH(h) && !(h.grundYear > 0)),
    hNum('grundPromille', 'Grundskyld (land tax) ‰ of land value', 'num', 0, 40, h => dkH(h) && !(h.grundYear > 0)),
  ] },
  { id: 'costs', title: 'Buying & selling costs', fields: [
    hNum('otherClosing', 'Other buying costs (lawyer, fees), today\'s money', 'money', 0, 10 * M, bought),
    hNum('basis', 'What you paid incl. buying costs (for the taxable gain)', 'money', 0, 1000 * M, h => h.ownedNow && h.use === 'rental'),
    hNum('sellCostPct', 'Selling costs: estate agent, fees (of value)', 'pct', 0, 0.2, h => h.sell),
  ] },
];

const cNum = (key: KeysOfType<CareerStep, number>, label: string, kind: NumKind, min: number, max: number, show?: (c: CareerStep) => boolean): NumField<CareerStep> => ({ key, label, kind, min, max, show });
const isBreak = (c: CareerStep) => c.kind === 'break', isJob = (c: CareerStep) => c.kind === 'job';
const NAMES: Record<CareerStep['kind'], string> = { break: 'Sabbatical', job: 'New job', move: 'Move abroad' };
export const defaultStepName = (k: CareerStep['kind']) => NAMES[k];

/** Fields of a break or job change card. Pension and raise fields apply to job changes. */
export const CAREER_FIELDS: Field<CareerStep>[] = [
  { key: 'name', label: 'Name', kind: 'text', maxLength: 40 },
  { key: 'kind', label: 'What happens', kind: 'sel', options: [['break', 'A break: no salary (sabbatical, leave, studies)'], ['job', 'A job change: new salary path'], ['move', 'A move to another country']] },
  { key: 'from', label: c => (isBreak(c) ? 'Break starts on' : isJob(c) ? 'New job starts on' : 'Move on'), kind: 'date', min: DATE_MIN, max: DATE_MAX },
  { key: 'country', label: c => (isJob(c) ? 'Country of the job' : 'Moving to'), kind: 'sel', show: c => c.kind !== 'break', options: [['', 'Where you live then'], ...COUNTRY_OPTIONS()] },
  { key: 'to', label: 'Back at work on', kind: 'date', min: DATE_MIN, max: DATE_MAX, show: isBreak },
  { key: 'after', label: 'Salary when you are back', kind: 'sel', show: isBreak, options: [['continue', 'As if you had kept working (raises carry on)'], ['last', 'As before the break (no raises during it)']] },
  { key: 'salaryFrom', label: 'Starting salary', kind: 'sel', show: isJob, options: [['continue', 'What you would earn by then (projected)'], ['set', 'A new amount']] },
  cNum('salary', "New salary per year (today's money)", 'money', 0, 100 * M, c => isJob(c) && c.salaryFrom === 'set'),
  cNum('growth', 'Raise per year', 'pct', -0.1, 0.2, isJob),
  cNum('pensionOwn', 'Own pension contribution', 'pct', 0, 0.5, isJob),
  cNum('pensionEmployer', 'Employer pension contribution', 'pct', 0, 0.5, isJob),
];
export const CAREER_FIELD_BY_KEY = new Map<string, Field<CareerStep>>(CAREER_FIELDS.map(f => [f.key, f]));
export const careerKey = (i: number, k: keyof CareerStep) => `career.${i}.${k}`;
export const partnerCareerKey = (i: number, k: keyof CareerStep) => `partnerCareer.${i}.${k}`;

export const HOME_FIELDS: Field<Home>[] = HOME_SECTIONS.flatMap(s => s.fields);

// ---- things you own ----

/** How a thing's value changes, as the person picks it. */
export const THING_RULES: ReadonlyArray<readonly [Thing['rule'], string]> = [
  ['fixed', 'Keeps its value (you update it)'],
  ['declining', 'Loses value: a share a year'],
  ['straight', 'Loses value evenly until a date'],
  ['growing', 'Gains value: a share a year'],
];
/** At most this many things. */
export const MAX_THINGS = 50;
const tNum = (key: KeysOfType<Thing, number>, label: NumField<Thing>['label'], kind: NumKind, min: number, max: number, show?: (t: Thing) => boolean): NumField<Thing> =>
  ({ key, label, kind, min, max, show });
export const THING_FIELDS: Field<Thing>[] = [
  { key: 'name', label: 'Name', kind: 'text', maxLength: 40 },
  tNum('value', 'Value today', 'money', 0, 1000 * M),
  { key: 'rule', label: 'How its value changes', kind: 'sel', options: THING_RULES },
  tNum('perYear', t => (t.rule === 'growing' ? 'Gains per year' : 'Loses per year'), 'pct', 0, 1, t => t.rule === 'declining' || t.rule === 'growing'),
  { ...tNum('floor', 'Never worth less than', 'money', 0, 1000 * M, t => t.rule === 'declining'), help: 'What it will still sell for when old: a car for parts, a well-kept piece of furniture.' },
  { key: 'until', label: 'Reaches its end value on', kind: 'date', min: DATE_MIN, max: DATE_MAX, show: t => t.rule === 'straight' },
  tNum('residual', 'Worth at the end', 'money', 0, 1000 * M, t => t.rule === 'straight'),
];
export const THING_FIELD_BY_KEY = new Map<string, Field<Thing>>(THING_FIELDS.map(f => [f.key, f]));
export const thingKey = (i: number, k: keyof Thing) => `things.${i}.${k}`;

/** A thing's id: the app's own (t1, t2, …) or Kontoro's account id, which may be any text up to 100 characters. */
const validThingId = (x: unknown): x is string => typeof x === 'string' && x.length >= 1 && x.length <= 100 && !/[\u0000-\u001f]/.test(x);

/** A valid thing from anything; invalid values fall back to `defaults` (a new thing). */
export function sanitizeThing(raw: unknown, defaults?: Thing): Thing {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const { id: _, ...d } = defaults ?? THING_DEFAULTS;
  const out = sanitizeObject(src, THING_FIELDS, d as Thing);
  return validThingId(src.id) ? { id: src.id, ...out } : out;
}

/** A new thing for the "Add a thing" button: keeps its value; a straight line, if chosen, ends in 5 years. */
export function newThing(I: Inputs): Thing {
  const y = ymd(dayOf(I.startDate)).y;
  return { ...THING_DEFAULTS, id: freeId('t', I.things.map(t => t.id)), name: I.things.length ? `Thing ${I.things.length + 1}` : THING_DEFAULTS.name, until: `${y + 5}-01-01` };
}
export const HOME_FIELD_BY_KEY = new Map<string, Field<Home>>(HOME_FIELDS.map(f => [f.key, f]));

/** Why a value is not accepted for a field, or null when it is. */
export function fieldError<T>(f: Field<T>, v: unknown): 'type' | 'int' | 'min' | 'max' | null {
  if (f.kind === 'bool') return typeof v === 'boolean' ? null : 'type';
  if (f.kind === 'sel') return f.options.some(([k]) => k === v) ? null : 'type';
  if (f.kind === 'text') return typeof v === 'string' && v.trim().length > 0 && v.length <= f.maxLength ? null : 'type';
  if (f.kind === 'date') return !isIsoDate(v) ? 'type' : v < f.min ? 'min' : v > f.max ? 'max' : null;
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'type';
  if (f.kind === 'int' && !Number.isInteger(v)) return 'int';
  // tolerate float noise from the % conversion (e.g. 7 / 100)
  const eps = 1e-9 * Math.max(1, Math.abs(f.max - f.min));
  if (v < f.min - eps) return 'min';
  if (v > f.max + eps) return 'max';
  return null;
}

/** Field keys: an input key, or "homes.<index>.<key>" for a home's field. */
export interface Issue { level: 'error' | 'warn'; keys: string[]; msg: string }
export const homeKey = (i: number, k: keyof Home) => `homes.${i}.${k}`;

function homeChecks(I: Inputs, h: Home, i: number): Issue[] {
  const out: Issue[] = [];
  const warn = (keys: (keyof Home)[], msg: string) => out.push({ level: 'warn', keys: keys.map(k => homeKey(i, k)), msg: `${h.name}: ${msg}` });
  const first = I.startDate, last = isoOf(planEnd(I) - 1), span = `${fmtDate(first)}–${fmtDate(last)}`;
  if (!h.ownedNow) {
    if (h.buyDate < first) warn(['buyDate'], `the purchase date is before today, so it is never bought. If you own it already, tick "I own it today".`);
    else if (h.buyDate > last) warn(['buyDate'], `the purchase date is after the plan (${span}), so it is never bought.`);
    if (h.downPct + h.mortgagePct > 1 + 1e-9) warn(['downPct', 'mortgagePct'], `down payment plus ${h.country === 'dk' ? 'realkredit loan' : 'mortgage'} is more than 100% of the price: you pay for more than the home costs.`);
    if (h.country === 'dk' && h.downPct < 0.05 - 1e-9) warn(['downPct'], 'Danish rules require at least 5% udbetaling (down payment) of your own money.');
    const cap = h.use === 'holiday' ? 0.6 : 0.8;
    if (h.country === 'dk' && h.mortgagePct > cap + 1e-9) warn(['mortgagePct'], `realkredit loans are limited to ${cap * 100}% of the value of ${h.use === 'holiday' ? 'a summer house' : 'a home'}; the rest is normally a bank loan.`);
  } else if (h.mortgageDebt + h.bankDebt > h.price) {
    warn(['mortgageDebt', 'bankDebt'], 'the loans are larger than the value today.');
  }
  if ((h.ownedNow ? h.mortgageDebt > 0 : h.mortgagePct > 0) && h.ioYears >= h.mortgageTerm)
    warn(['ioYears'], `the interest-only period covers the whole ${h.country === 'dk' ? 'realkredit' : 'mortgage'} term, so the loan is never repaid.`);
  if (h.sell) {
    if (!h.ownedNow && h.sellDate <= h.buyDate) warn(['sellDate'], 'the sale date must be after the purchase date, so it is never sold.');
    else if (h.sellDate < first || h.sellDate > last) warn(['sellDate'], `the sale date is outside the plan (${span}), so it is never sold.`);
  }
  return out;
}

/**
 * Checks across fields. 'error' means the model cannot run with these values (the change is refused);
 * 'warn' means the model runs but the result is probably not what was meant.
 */
export function crossChecks(I: Inputs): Issue[] {
  const out: Issue[] = [];
  const born = dayOf(I.birthDate), today = dayOf(I.startDate);
  if (born > today) out.push({ level: 'error', keys: ['birthDate'], msg: 'The date of birth is after today.' });
  else if (I.endAge <= ageOn(born, today)) out.push({ level: 'error', keys: ['endAge', 'birthDate'], msg: `"Plan to age" must be later than your age today (${ageOn(born, today)}).` });
  if (I.partner && dayOf(I.partnerBirth) > dayOf(I.startDate)) out.push({ level: 'error', keys: ['partnerBirth'], msg: "The partner's date of birth is after today." });
  if ((I.alderYearly ?? 0) > 9_900 && countriesLivedIn(I).has('dk')) out.push({ level: 'warn', keys: ['alderYearly'], msg: 'Above the 9.900 kr yearly limit for aldersopsparing (64.200 kr in the last 7 years before folkepension): only the limit is counted, the rest stays ratepension.' });
  if ((I.alderNow ?? 0) > I.pension) out.push({ level: 'error', keys: ['alderNow'], msg: 'The aldersopsparing part cannot be more than the pension savings.' });
  if (I.pensionScheme === '53a' && (I.ordinaryNow ?? 0) > I.pension) out.push({ level: 'error', keys: ['ordinaryNow'], msg: 'The ordinary part can\'t be more than your pension savings.' });
  else if (I.pensionScheme === '53a' && (I.alderNow ?? 0) > (I.ordinaryNow ?? 0)) out.push({ level: 'warn', keys: ['alderNow', 'ordinaryNow'], msg: 'Aldersopsparing is part of the ordinary scheme: only up to the ordinary part counts as aldersopsparing.' });
  if (I.retireAge > I.endAge) out.push({ level: 'error', keys: ['retireAge'], msg: `Enter an age up to ${I.endAge}, the plan's last age (or raise "Plan to age").` });
  else if (born <= today && I.retireAge <= ageOn(born, today)) out.push({ level: 'warn', keys: ['retireAge'], msg: `You are ${ageOn(born, today)} today, so a retirement age of ${I.retireAge} means you are already retired: no salary from today. Enter a later age if you still work.` });
  if ((I.goalAge ?? 0) > 0 && born <= today && (I.goalAge <= ageOn(born, today) || I.goalAge > I.endAge)) out.push({ level: 'warn', keys: ['goalAge'], msg: `Enter an age between ${ageOn(born, today) + 1} and ${I.endAge} to reach the goal by (or 0 for none).` });
  if (I.payoutAge > I.endAge) out.push({ level: 'warn', keys: ['payoutAge'], msg: 'Pension payouts start after the end of the plan, so the pension is never paid out.' });
  I.homes.forEach((h, i) => out.push(...homeChecks(I, h, i)));
  const end = planEnd(I), retire = birthday(dayOf(I.birthDate), I.retireAge);
  I.career.forEach((c, i) => {
    const why = stepIgnored(I, c, end);
    if (why) out.push({ level: 'warn', keys: [careerKey(i, c.kind === 'break' && why.includes('ends') ? 'to' : 'from')], msg: `${c.name}: not used, ${why}.` });
    else if (dayOf(c.from) >= retire) out.push({ level: 'warn', keys: [careerKey(i, 'from')], msg: `${c.name}: starts after you retire (${fmtDate(isoOf(retire))}), so it changes nothing.` });
  });
  if (I.partner && I.partnerCareer?.length) {
    const PW = partnerWork(I), pRetire = birthday(dayOf(I.partnerBirth), I.partnerRetireAge);
    PW.career.forEach((c, i) => {
      const why = stepIgnored(PW, c, end);
      if (why) out.push({ level: 'warn', keys: [partnerCareerKey(i, c.kind === 'break' && why.includes('ends') ? 'to' : 'from')], msg: `Partner's ${c.name}: not used, ${why}.` });
      else if (dayOf(c.from) >= pRetire) out.push({ level: 'warn', keys: [partnerCareerKey(i, 'from')], msg: `Partner's ${c.name}: starts after they retire (${fmtDate(isoOf(pRetire))}), so it changes nothing.` });
    });
  }
  return out;
}

function sanitizeObject<T extends object>(src: Record<string, unknown>, fields: Field<T>[], defaults: T): T {
  const out = { ...defaults };
  const w = out as unknown as Record<string, unknown>;
  for (const f of fields) {
    let v = src[f.key as string];
    if (f.kind === 'text' && typeof v === 'string') v = v.trim().slice(0, f.maxLength);
    if (f.key in src && fieldError(f, v) === null) w[f.key as string] = v;
  }
  return out;
}

const validId = (x: unknown): x is string => typeof x === 'string' && /^[\w-]{1,40}$/.test(x);
const withId = <T extends { id?: string }>(out: T, src: Record<string, unknown>): T => (validId(src.id) ? { id: src.id, ...out } : out);

/** A valid home from anything; invalid values fall back to `defaults` (a new home named `name`). */
export function sanitizeHome(raw: unknown, name = HOME_DEFAULTS.name, defaults?: Home): Home {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const { id: _, ...d } = defaults ?? { ...HOME_DEFAULTS, name };
  return withId(sanitizeObject(src, HOME_FIELDS, d as Home), src);
}

/** A valid break, job change or move from anything; invalid values fall back to `defaults`. */
export function sanitizeCareerStep(raw: unknown, defaults?: CareerStep): CareerStep {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kind = src.kind === 'job' || src.kind === 'move' ? src.kind : 'break';
  const { id: _, ...d } = defaults ?? { ...CAREER_DEFAULTS, name: NAMES[kind] };
  return withId(sanitizeObject(src, CAREER_FIELDS, d as CareerStep), src);
}

/** The first id `prefix1`, `prefix2`, … not in use. */
export const freeId = (prefix: string, used: Iterable<string | undefined>): string => {
  const u = new Set(used);
  for (let k = 1; ; k++) if (!u.has(`${prefix}${k}`)) return `${prefix}${k}`;
};

/**
 * Every home and work change gets an id unique in its list (scenarios refer to them). Missing or
 * repeated ids are filled in order with h1, h2, … (c1, … for work changes), so the same saved
 * inputs always get the same ids.
 */
export function withIds<T extends { id?: string }>(list: T[], prefix: string): T[] {
  const seen = new Set<string>();
  const kept = list.map(x => (x.id && !seen.has(x.id) ? (seen.add(x.id), x.id) : undefined));
  return list.map((x, i) => {
    if (kept[i]) return x.id === kept[i] ? x : { ...x, id: kept[i] };
    const id = freeId(prefix, [...seen]);
    seen.add(id);
    return { ...x, id };
  });
}

/**
 * Builds valid inputs from anything (e.g. localStorage): older formats are migrated, unknown keys
 * are dropped and values of the wrong type or out of bounds fall back to the default.
 */
export function sanitizeInputs(raw: unknown, defaults: Inputs = DEFAULTS): Inputs {
  const src = migrateInputs((raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>);
  const out = sanitizeObject(src, FIELDS, defaults);
  out.homes = withIds(Array.isArray(src.homes) ? src.homes.map((h, i) => sanitizeHome(h, `Home ${i + 1}`)) : defaults.homes.map(h => ({ ...h })), 'h');
  out.children = Array.isArray(src.children) ? src.children.filter(isIsoDate).slice(0, 12) : [...defaults.children];
  out.things = withIds(Array.isArray(src.things) ? src.things.slice(0, MAX_THINGS).map(t => sanitizeThing(t)) : (defaults.things ?? []).map(t => ({ ...t })), 't');
  out.career = withIds(Array.isArray(src.career) ? src.career.slice(0, 20).map(c => sanitizeCareerStep(c)) : defaults.career.map(c => ({ ...c })), 'c');
  // the partner has breaks and job changes only (no moves: the household lives where you do), and no country of their own
  out.partnerCareer = withIds(Array.isArray(src.partnerCareer) ? src.partnerCareer.slice(0, 20).map(c => sanitizeCareerStep(c)).filter(c => c.kind !== 'move').map(c => ({ ...c, country: '' as const })) : (defaults.partnerCareer ?? []).map(c => ({ ...c })), 'p');
  if (typeof src.taxSystem === 'string' && src.taxSystem in TAX_SYSTEM_NAMES) out.taxSystem = src.taxSystem as Inputs['taxSystem'];
  // homes saved before homes had a country are in the country you lived in
  if (Array.isArray(src.homes)) src.homes.forEach((h, i) => { if (!(h && typeof h === 'object' && 'country' in h)) out.homes[i].country = out.taxSystem; });
  if (isIsoDate(src.startDate)) out.startDate = src.startDate;
  // saved before a partner had their own costs, a moving-in date and a rent together: the plan stays as it was
  // (already together, costs as entered)
  if (src.partner === true && !('partnerLiving' in src)) {
    out.partnerLiving = 0; out.partnerYearly = 0; out.partnerSavings = 0; out.partnerFrom = defaults.partnerFrom < out.startDate ? defaults.partnerFrom : '2000-01-01';
  }
  if (!('rentTogether' in src) && 'rent' in src) out.rentTogether = out.rent;
  if (crossChecks(out).some(i => i.level === 'error')) { out.birthDate = defaults.birthDate; out.endAge = defaults.endAge; }
  return out;
}

/** A new home for the "Add a home" button: bought on 1 January next year, named after its position. */
export function newHome(I: Inputs): Home {
  const y = ymd(dayOf(I.startDate)).y;
  return { ...HOME_DEFAULTS, id: freeId('h', I.homes.map(h => h.id)), country: I.taxSystem, name: `Home ${I.homes.length + 1}`, buyDate: `${y + 1}-01-01`, sellDate: `${y + 30}-01-01` };
}

const jan1 = (y: number) => `${y}-01-01`;
const plusYears = (iso: string, n: number): string => { const d: string = `${+iso.slice(0, 4) + n}${iso.slice(4)}`; return isIsoDate(d as unknown) ? d : d.replace('-02-29', '-02-28'); };

/**
 * A new break or job change, placed after the last one. A job change right after a break starts the
 * day the break ends, on the salary you would have reached (the usual "back to work" case).
 */
export function newCareerStep(I: Inputs, kind: CareerStep['kind']): CareerStep {
  if (kind === 'move') {
    const y0m = ymd(dayOf(I.startDate)).y, lastM = I.career.at(-1);
    const from = lastM ? plusYears(lastM.kind === 'break' ? lastM.to : lastM.from, 2) : jan1(y0m + 5);
    const to = COUNTRY_OPTIONS().map(([id]) => id).find(id => id !== I.taxSystem) as CareerStep['country'];
    return { ...CAREER_DEFAULTS, id: freeId('c', I.career.map(c => c.id)), kind, name: NAMES.move, from, to: plusYears(from, 1), country: to };
  }
  const y0 = ymd(dayOf(I.startDate)).y, last = I.career.at(-1);
  const terms = { growth: I.salaryGrowth, pensionOwn: I.pensionOwn, pensionEmployer: I.pensionEmployer, salary: I.salary };
  const lastJob = [...I.career].reverse().find(c => c.kind === 'job');
  if (lastJob) Object.assign(terms, { growth: lastJob.growth, pensionOwn: lastJob.pensionOwn, pensionEmployer: lastJob.pensionEmployer });
  const n = I.career.filter(c => c.kind === kind).length + 1;
  if (kind === 'job') {
    const from = last ? (last.kind === 'break' ? last.to : plusYears(last.from, 3)) : jan1(y0 + 3);
    return { ...CAREER_DEFAULTS, id: freeId('c', I.career.map(c => c.id)), ...terms, kind, name: n > 1 ? `Job ${n + 1}` : 'New job', from, to: plusYears(from, 1), salaryFrom: 'continue' };
  }
  const from = last ? plusYears(last.kind === 'break' ? last.to : last.from, 2) : jan1(y0 + 3);
  return { ...CAREER_DEFAULTS, id: freeId('c', I.career.map(c => c.id)), ...terms, kind, name: n > 1 ? `Break ${n}` : 'Sabbatical', from, to: plusYears(from, 1), after: 'continue' };
}

/**
 * Starting points for a home's running costs and loan, by kind. Rough typical values to edit,
 * not sourced figures; they leave name, use (except summer house), price and years alone.
 */
export const HOME_PRESETS: ReadonlyArray<{ id: string; label: string; set: Partial<Home> }> = [
  { id: 'apartment', label: 'Apartment', set: { landShare: 0.15, ownerCosts: 3500, utilities: 1200, maintenance: 0.005, mortgagePct: 0.8 } },
  { id: 'house', label: 'House', set: { landShare: 0.35, ownerCosts: 1500, utilities: 2500, maintenance: 0.01, mortgagePct: 0.8 } },
  { id: 'summer', label: 'Summer house', set: { use: 'holiday', landShare: 0.4, ownerCosts: 1000, utilities: 1000, maintenance: 0.01, mortgagePct: 0.6 } },
];
