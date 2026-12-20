import type { CareerStep, Home, Inputs, Thing } from './types';

/** Template for a new thing you own: keeps its value (the person picks how it changes). `until` is set by the UI. */
export const THING_DEFAULTS: Thing = { name: 'Car', value: 100000, rule: 'fixed', perYear: 0.15, floor: 0, until: '2032-01-01', residual: 0 };

/** Template for a new break or job change (the UI fills in dates, rates and names). */
export const CAREER_DEFAULTS: CareerStep = {
  kind: 'break', name: 'Sabbatical', from: '2030-01-01', to: '2031-01-01', after: 'continue',
  salaryFrom: 'continue', salary: 600000, growth: 0.03, pensionOwn: 0.04, pensionEmployer: 0.08, country: '',
};

/** Template for a new home: an apartment taken over on 1 January 2028 with 5% down, 80% realkredit and a bank loan for the rest. */
export const HOME_DEFAULTS: Home = {
  name: 'Home 1', country: 'dk', use: 'home', ownedNow: false, buyDate: '2028-01-01',
  price: 3500000, basis: 0, downPct: 0.05, mortgagePct: 0.8, mortgageDebt: 0, bankDebt: 0,
  mortgageRate: 0.04, bidrag: 0.008, mortgageTerm: 30, ioYears: 0,
  rateType: 'fixed', resetYears: 5, rateLater: 0.035, refi: false, refiDate: '2032-01-01', refiRate: 0.03, refiCost: 15000, bankRate: 0.06, bankTerm: 15,
  appreciation: 0.03, ownerCosts: 3500, utilities: 1200, maintenance: 0.005, landShare: 0.2, grundPromille: 5.1, evsYear: 0, grundYear: 0,
  otherClosing: 40000, sell: false, sellDate: '2060-01-01', sellCostPct: 0.02, rentIncome: 0,
};

/**
 * Example inputs (DKK). These are round sample figures, not anyone's real finances:
 * the repo is public. Personal figures belong in src/defaults.local.json (gitignored),
 * which overrides these keys when present, or in the browser (saved in localStorage).
 */
export const EXAMPLE_DEFAULTS: Inputs = {
  taxSystem: 'dk', eurDkk: 7.46,
  // The app replaces startDate with today. Dates on 1 January keep the example's years whole.
  startDate: '2027-01-01', birthDate: '1997-01-01', retireAge: 65, endAge: 90, goal: 0, goalAge: 0,
  salary: 600000, salaryGrowth: 0.03,
  pensionOwn: 0.04, pensionEmployer: 0.08, career: [],
  payoutAge: 67, payoutYears: 25, statePension: 7000, statePensionAge: 70,
  pensionPayout: 'rate', alderYearly: 0, alderNow: 0, pensionScheme: 'ordinary', ordinaryNow: 0,
  children: [], childCost: 3000, childBenefit: 'full',
  partner: false, partnerBirth: '1995-01-01', partnerSalary: 450000, partnerGrowth: 0.025, partnerPensionOwn: 0.04, partnerPensionEmployer: 0.08,
  partnerRetireAge: 67, partnerPension: 0, partnerStatePension: 7000, married: false,
  partnerFrom: '2020-01-01', partnerLiving: 5000, partnerYearly: 20000, rentTogether: 12000, partnerSavings: 0, partnerCareer: [],
  living: 7000, yearly: 40000, rent: 9000, retireSpend: 0.85, spendRule: 'fixed', spendFloor: 0.8,
  cash: 150000, ask: 100000, depot: 0, pension: 50000,
  invest: 5000, investGrowth: 0.02, bufferMonths: 6, sweep: true, fillAsk: false, depotLager: 1, exitDefer: true,
  inflation: 0.025, eqReturn: 0.07, eqVol: 0.16, penReturn: 0.055, penVol: 0.11, cashRate: 0.01, swr: 0.035, retCorr: 0.8, homeVol: 0.08, homeCorr: 0.3, rateVol: 0.01,
  kommune: 0.2339, kirke: 0, thresholdIndex: 0.025,
  flatIncome: 0.37, flatGains: 0.17, flatProperty: 0.005, flatBuyCost: 0.03,
  usdDkk: 6.4, chfDkk: 8.0, esRegion: 'madrid', esPensionWealth: true, esFreePayout: 'all', palExemptAbroad: true, esIndex: 0, take53: 'payout', abroadPension: 'salary', take53Date: '2040-01-01', yearsAbroad: 0, usStateTax: 0.05, usPropertyTax: 0.01, chMultiplier: 2.14,
  homes: [{ ...HOME_DEFAULTS }],
  things: [],
};

// Optional local override, never committed, and only for the dev server (`npm run dev`): a build would
// otherwise copy it into the page as every visitor's first inputs, and tests would run on it. Builds and
// tests always use the example figures (scripts/check-public.mjs fails a build that contains its values).
const local = import.meta.glob('../defaults.local.json', { eager: true, import: 'default' }) as Record<string, Partial<Inputs>>;
const personal = import.meta.env.DEV && import.meta.env.MODE !== 'test' ? Object.values(local)[0] ?? {} : {};
export const DEFAULTS: Inputs = { ...EXAMPLE_DEFAULTS, ...personal };
