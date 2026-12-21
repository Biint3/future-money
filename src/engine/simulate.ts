import type { Home, HomeIncome, HomeYear, IncomeTaxContext, IncomeTaxResult, Inputs, PlanEvent, Point, RunResult, SaleContext, SavingsRoom, TaxSystem, TaxSystemId, YearRow } from './types';
import { ageOn, birthday, dayFrom, dayOf, daysInMonth, isoOf, ymd, yearsBetween } from './dates';
import { DEFAULTS, HOME_DEFAULTS } from './defaults';
import { getTaxSystem } from './tax';
import { dkRates } from './tax/dk/rates';
import { dkNonResidentPensionTax } from './tax/dk';
import { ES_2026 } from './tax/es/rates-2026';
import { esPensionDetail, folkepensionShare } from './statePension';
import { careerSegments, partnerWork, residence } from './career';
import { NO_DEFERRAL, deferOnLeaving, defers, repayOnSale, type ExitDeferral } from './tax/dk/exitDeferral';
import { thingsAt } from './things';

export function annuity(principal: number, rateY: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = rateY / 12;
  return r === 0 ? principal / months : principal * r / (1 - Math.pow(1 + r, -months));
}

/**
 * Seeded standard normal generator: the seed is scrambled (so consecutive seeds 1, 2, 3 … give
 * unrelated streams), then mulberry32 uniforms feed Box–Muller, using both the cos and sin outputs.
 */
export function rngNormal(seed: number): () => number {
  let h = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) >>> 0;
  let s = h;
  const u = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  return () => {
    if (spare !== null) { const z = spare; spare = null; return z; }
    let a = 0; while (a === 0) a = u();
    const r = Math.sqrt(-2 * Math.log(a)), th = 2 * Math.PI * u();
    spare = r * Math.sin(th);
    return r * Math.cos(th);
  };
}

/**
 * Correlated monthly shocks [stocks, pension, home prices]: one shared market shock Z drives stocks;
 * pension = ρp·Z + √(1−ρp²)·ε and home prices = ρh·Z + √(1−ρh²)·η, with ε, η independent.
 * All three are standard normal; corr(stocks, pension) = ρp, corr(stocks, homes) = ρh and
 * corr(pension, homes) = ρp·ρh.
 */
export function correlatedShocks(randn: () => number, rhoPen: number, rhoHome = 0): () => [number, number, number] {
  const clamp = (x: number) => Math.max(-1, Math.min(1, x));
  const rp = clamp(rhoPen), kp = Math.sqrt(1 - rp * rp), rh = clamp(rhoHome), kh = Math.sqrt(1 - rh * rh);
  return () => { const z = randn(), e = randn(), n = randn(); return [z, rp * z + kp * e, rh * z + kh * n]; };
}

export interface RunOptions {
  seed?: number;
  /**
   * Guardrails: cash-free investments (ASK + investment account) the plan expects at each year's 1 January,
   * by year index. Defaults to the median path's (computed once per inputs object) in a seeded run.
   */
  guardRef?: number[];
  /** Also record month-end balances (for the charts). */
  points?: boolean;
}

/** A home's state during the run. Yearly cost rates are set on 1 January and at purchase. */
interface HomeState {
  h: Home; buyDay: number; sellDay: number; growth: { mu: number; g1: number; l12: number; v12: number };
  owned: boolean; value: number; mort: number; bank: number;
  mortPay: number; bankPay: number; ioLeft: number; basis: number;
  /** Current realkredit rate, months of the term left, and the days its rate resets or it is refinanced. */
  rate: number; mLeft: number; resets: Set<number>; refiDay: number;
  evs: number; grund: number; running: number; rent: number;
}

/** Starts the loans on a home: monthly annuity payments after any interest-only months. */
function startLoans(s: HomeState, mortMonths: number, ioMonths: number, bankMonths: number, day: number, end: number): void {
  s.ioLeft = ioMonths; s.rate = s.h.mortgageRate; s.mLeft = mortMonths;
  s.mortPay = annuity(s.mort, s.rate, mortMonths - ioMonths);
  s.resets = new Set(s.mort > 0 ? resetDays(s.h, day, mortMonths, end) : []);
  s.bankPay = annuity(s.bank, s.h.bankRate, bankMonths);
}

/** A variable rate resets on each anniversary of the loan's start, every resetYears, within the term and the plan. */
function resetDays(h: Home, day: number, mortMonths: number, end: number): number[] {
  if (h.rateType !== 'variable' || !Number.isFinite(day)) return [];
  const d = ymd(day), step = Math.max(1, Math.round(h.resetYears)), out: number[] = [];
  for (let k = step; k * 12 < mortMonths; k += step) { const r = dayFrom(d.y + k, d.m, d.d); if (r >= end) break; out.push(r); }
  return out;
}

const emptyHomeYear = (): HomeYear => ({
  owned: false, value: 0, mortgage: 0, bankLoan: 0, months: 0, interest: 0, bidrag: 0, principal: 0,
  evs: 0, grund: 0, running: 0, rentIncome: 0, purchaseCash: 0, purchasePrice: 0, saleNet: 0, salePrice: 0, saleCost: 0, taxableGain: 0, refi: 0, saleTax: 0, interestRelief: 0, imputedTax: 0, liquidBefore: 0, bought: false, sold: false,
});

/** The first day after the plan: 1 January after the year you turn `endAge`. */
export function planEnd(I: Pick<Inputs, 'birthDate' | 'endAge'>): number {
  return dayFrom(ymd(birthday(dayOf(I.birthDate), I.endAge)).y + 1, 1, 1);
}

/**
 * Simulation from the start date to 31 December of the year you turn `endAge`, by calendar month.
 * A month is split at any dated event inside it (a purchase, a sale, a birthday that starts
 * retirement or a pension), and every flow, return and interest charge is prorated by the days of
 * each piece: a calendar month counts as one twelfth of a year. Taxes are withheld on an estimate
 * and trued up each 31 December. Prices and salary move each 1 January by the growth since the start.
 *
 * Without a seed it follows the median market path; with a seed it draws lognormal returns with
 * correlated stock, pension and home price shocks (for Monte Carlo), one draw per piece, with the
 * variance scaled to its length (so a split month has the same spread as a whole one).
 */
/** Investments at each year's 1 January on the median path, per inputs object (one Monte Carlo batch). */
const refCache = new WeakMap<object, number[]>();
function medianInvestments(inp: Partial<Inputs>, I: Inputs): number[] {
  let r = refCache.get(inp);
  if (!r) {
    const Y = run(inp).years;
    r = Y.map((_, k) => (k === 0 ? I.ask + I.depot : Y[k - 1].ask + Y[k - 1].depot));
    refCache.set(inp, r);
  }
  return r;
}

export function run(inp: Partial<Inputs>, opts: RunOptions = {}): RunResult {
  const I: Inputs = { ...DEFAULTS, ...inp };
  I.homes = (I.homes ?? []).map(h => ({ ...HOME_DEFAULTS, ...h }));
  I.things = I.things ?? [];
  // tax rules by country, built once; T is the country you live in today
  const systems = new Map<TaxSystemId, TaxSystem>();
  const sys = (id: TaxSystemId) => { let t = systems.get(id); if (!t) { t = getTaxSystem(I, id); systems.set(id, t); } return t; };
  const T = sys(I.taxSystem);
  const shocks = opts.seed != null ? correlatedShocks(rngNormal(opts.seed), I.retCorr, I.homeCorr) : null;
  // variable mortgage rates at their resets: a separate stream, so the market draws stay the same
  const rateRand = opts.seed != null ? rngNormal(opts.seed + 0x5bd1e995) : null;
  // Return over `fm` months. Without a shock: the median path, (1+μ)^(fm/12) − 1. With a shock z:
  // lognormal with the same median, exp(ln(1+μ)·fm/12 + σ·√(fm/12)·z) − 1. Constants per asset.
  interface Rate { mu: number; g1: number; l12: number; v12: number }
  const rate = (mu: number, vol: number): Rate => ({ mu, g1: Math.pow(1 + mu, 1 / 12) - 1, l12: Math.log(1 + mu) / 12, v12: vol / Math.sqrt(12) });
  const ret = (c: Rate, z: number | null, fm: number) => {
    if (fm === 1) return z === null ? c.g1 : Math.exp(c.l12 + c.v12 * z) - 1;
    return z === null ? Math.pow(1 + c.mu, fm / 12) - 1 : Math.exp(c.l12 * fm + c.v12 * Math.sqrt(fm) * z) - 1;
  };
  const eqRate = rate(I.eqReturn, I.eqVol), penRate = rate(I.penReturn, I.penVol);

  const start = dayOf(I.startDate), birth = dayOf(I.birthDate);
  if (!Number.isFinite(start) || !Number.isFinite(birth)) throw new Error(`Invalid date: ${I.startDate} / ${I.birthDate}`);
  const end = planEnd(I);
  const startY = ymd(start).y, birthY = ymd(birth).y;
  const retireDay = birthday(birth, I.retireAge), payoutDay = birthday(birth, I.payoutAge);
  const payoutEnd = birthday(birth, I.payoutAge + I.payoutYears), stateDay = birthday(birth, I.statePensionAge);
  /** Price level on a day, today = 1. */
  const priceAt = (day: number) => Math.pow(1 + I.inflation, yearsBetween(start, Math.max(start, day)));
  const ageAt = (day: number) => yearsBetween(birth, day);

  let cash = I.cash, ask = I.ask, depot = I.depot, pen = I.pension;
  // a partner: their job to their retirement, their own pension pot (paid out over the payout period from
  // their payout age) and their state pension
  const P = !!I.partner && Number.isFinite(dayOf(I.partnerBirth));
  const pBirth = P ? dayOf(I.partnerBirth) : NaN;
  const pRetireDay = P ? birthday(pBirth, I.partnerRetireAge) : NaN, pPayoutDay = P ? birthday(pBirth, I.payoutAge) : NaN;
  const pPayoutEnd = P ? birthday(pBirth, I.payoutAge + I.payoutYears) : NaN, pStateDay = P ? birthday(pBirth, I.statePensionAge) : NaN;
  let pen2 = P ? Math.max(0, I.partnerPension) : 0, palLoss2 = 0;
  // living together from a day (today at the earliest): from then their income, taxes, costs and pension are the
  // household's, the rent is the one you pay together and the savings they bring join yours. Before, the plan is yours alone.
  const fromDay = P ? dayOf(I.partnerFrom ?? '') : NaN;
  const togetherDay = P ? (Number.isFinite(fromDay) ? Math.max(start, fromDay) : start) : Infinity;
  const together = (day: number) => day >= togetherDay;
  /** The partner's pension counts in the household's balances once you live together. */
  const pen2At = (day: number) => (day > togetherDay || togetherDay === start ? pen2 : 0);
  if (togetherDay === start) cash += Math.max(0, I.partnerSavings ?? 0);
  // a pension earned working abroad (an employer plan in the country you live and work in), apart from today's
  // country's scheme: paid out over the same period, taxed as pension income where you live
  let penF = 0;
  const marriedEver = P && !!I.married;
  // parts of the pension: a § 53 A scheme (no deduction, return taxed as capital income, tax-free payout),
  // aldersopsparing (tax-free payout) and livrente (paid until the plan ends); the rest is ratepension
  const s53 = I.pensionScheme === '53a';
  let pS = s53 ? Math.max(0, pen - Math.min(Math.max(0, I.ordinaryNow ?? 0), pen)) : 0;
  let pA = Math.min(Math.max(0, I.alderNow ?? 0), pen - pS), pL = I.pensionPayout === 'life' ? pen - pS - pA : 0;
  // contributions still in the tax-free pots (today's balances count as contributions), for a payout taxed on its growth
  let cS = pS, cA = pA;
  // The investment account in two parts by `lagerShare`: one taxed each year on its gains (Denmark: ETFs,
  // lagerbeskatning), the rest when sold (shares, realisation). Both earn the same return and every deposit and
  // sale is split between them by the share, so each stays its share of the account; each has its own cost basis.
  // basisL/basisR: the cost the tax counts (the lager tax and exit tax step it up to the value); depotCost: what
  // was paid, which a country taxing gains when sold counts after you move there (Spain: art. 35 LIRPF, no step-up)
  const lagerShare = (sys: TaxSystem) => (sys.freeAccountMode === 'choice' ? Math.min(1, Math.max(0, I.depotLager ?? 1)) : sys.freeAccountMode === 'lager' ? 1 : 0);
  let lag = lagerShare(T), basisL = I.depot * lag, basisR = I.depot * (1 - lag), depotCost = I.depot, askDepCum = I.ask;
  const addBasis = (x: number) => { basisL += x * lag; basisR += x * (1 - lag); };
  let askLoss = 0, depotLoss = 0, palLoss = 0, loss53 = 0;
  // Denmark's deferred exit tax on shares, after a move abroad (henstand)
  let exitD: ExitDeferral = NO_DEFERRAL;
  let lastNki = 0, ranOut: number | null = null, ranOutRetired: number | null = null, gapAge: number | null = null, gapWorst = 0, gapMonths = 0, buyShortfall = 0, buyShortfallYear: number | null = null;
  const homes: HomeState[] = I.homes.map(h => {
    const s: HomeState = {
      h, buyDay: h.ownedNow ? NaN : dayOf(h.buyDate), sellDay: h.sell ? dayOf(h.sellDate) : NaN, growth: rate(h.appreciation, I.homeVol),
      owned: false, value: 0, mort: 0, bank: 0, mortPay: 0, bankPay: 0, ioLeft: 0, basis: 0, evs: 0, grund: 0, running: 0, rent: 0,
      rate: h.mortgageRate, mLeft: 0, resets: new Set(), refiDay: h.refi ? dayOf(h.refiDate) : NaN,
    };
    if (h.ownedNow) {
      Object.assign(s, { owned: true, value: h.price, mort: h.mortgageDebt, bank: h.bankDebt, basis: h.basis > 0 ? h.basis : h.price });
      startLoans(s, h.mortgageTerm * 12, h.ioYears * 12, h.bankTerm * 12, dayOf(I.startDate), planEnd(I));
    }
    return s;
  });
  // work: today's job, then breaks and job changes (deterministic)
  const segs = careerSegments(I, end);
  // the partner's work: today's job, then their breaks and job changes, up to their retirement
  const pWork = P ? partnerWork(I) : null;
  const pSegs = pWork ? careerSegments(pWork, end) : [];
  const res = residence(I, end);
  let ri = 0; // index into res of where you live now
  let R = T;  // that country's rules
  let si = 0, segYear = -1, segSalary = 0, psi = 0, pSegYear = -1, pSegSalary = 0;
  // public pensions earned by where you live and work (statePension.ts). Months count as y × 12 + m − 1.
  const mIdx = (day: number) => { const d = ymd(day); return d.y * 12 + d.m - 1; };
  const mDay = (k: number) => dayFrom(Math.floor(k / 12), (k % 12) + 1, 1);
  const startM = mIdx(start), m15 = mIdx(birthday(birth, 15)), mState = mIdx(stateDay);
  // Denmark's folkepension: today's country is Denmark; months lived there from 15 (less the years abroad entered),
  // then the plan's months there before pension age
  const dkOrigin = T.id === 'dk', abroadBefore = Math.round(Math.max(0, I.yearsAbroad ?? 0) * 12);
  const dkBefore = dkOrigin ? Math.max(0, Math.min(startM, mState) - m15 - abroadBefore) : 0;
  let dkPlan = 0, folke = NaN;
  // Spain's contributory pension, for work in Spain when the amount entered is not Spain's own
  const esOn = T.id !== 'es' && res.some(r => r.id === 'es'), EP = ES_2026.pension;
  const esBases = new Map<number, number>(), dkMonths = new Set<number>();
  let esMonths = 0, esDone = !esOn, esPenY = 0, esClaimDay = NaN, esMonthly = 0;
  const esExtra = (day: number, x: number) => Math.pow(1 + x, Math.max(0, Math.min(ymd(day).y, EP.extraUntil) - 2026));
  const esClaim65 = birthday(birth, EP.earlyAge), esClaim67 = birthday(birth, EP.age);
  // days on which something changes, inside the plan
  // children: birth to 18, with the child benefit's age bands (3, 7, 15) as events
  const kids = (I.children ?? []).map(dayOf).filter(Number.isFinite);
  const kidDays = kids.flatMap(k => [k, birthday(k, 3), birthday(k, 7), birthday(k, 15), birthday(k, 18)]);
  // the § 53 A pension taken out on a chosen date (today at the earliest)
  const take53Day = I.take53 === 'date' && s53 ? Math.max(start, dayOf(I.take53Date)) : NaN;
  const eventDays = [...new Set([retireDay, togetherDay, payoutDay, stateDay, take53Day, ...(esOn ? [esClaim65, esClaim67] : []), pRetireDay, pPayoutDay, pStateDay, ...kidDays, ...homes.flatMap(s => [s.buyDay, s.sellDay, s.refiDay, ...resetDays(s.h, s.h.ownedNow ? start : s.buyDay, s.h.mortgageTerm * 12, end)]), ...segs.map(s => s.from), ...pSegs.map(s => s.from), ...res.map(r => r.from)])]
    .filter(d => Number.isFinite(d) && d > start && d < end).sort((a, b) => a - b);
  const years: YearRow[] = [], points: Point[] = [], events: PlanEvent[] = [];
  let ei = 0; // next entry of eventDays
  const liquid = () => cash + ask + depot;
  // the withholding estimate only changes when the income behind it does: keep the last one
  const estimator = () => {
    let eS = NaN, eC = NaN, eO = NaN, eY = NaN, eP = NaN, eSt = NaN, eN = NaN, eR = NaN, eF = NaN, eA = NaN, eT: TaxSystem | null = null, estVal = 0;
    return (Tp: TaxSystem, salary: number, contrib: number, own: number, year: number, penPay: number, statePen: number, nki: number, rental: number, f: number, taxed: number) => {
      if (Tp === eT && salary === eS && contrib === eC && own === eO && year === eY && penPay === eP && statePen === eSt && nki === eN && rental === eR && f === eF && taxed === eA) return estVal;
      eT = Tp; eS = salary; eC = contrib; eO = own; eY = year; eP = penPay; eSt = statePen; eN = nki; eR = rental; eF = f; eA = taxed;
      estVal = Tp.incomeTax({ salary, pensionContrib: contrib, pensionOwn: eO, pensionTaxed: taxed, year: eY, pensionPay: penPay, statePension: statePen, nki, rentalIncome: rental, kommune: I.kommune, kirke: I.kirke, f }).total;
      return estVal;
    };
  };
  const estimate = estimator(), estimateP = estimator();
  const snapshot = (day: number, deflator: number) => {
    let home = 0, debt = 0;
    for (const s of homes) { home += s.value; debt += s.mort + s.bank; }
    const things = thingsAt(I.things, start, day);
    points.push({ date: isoOf(day), age: ageAt(day), deflator, cash, ask, depot, pension: pen + pen2At(day) + penF, home, debt, things, netWorth: cash + ask + depot + pen + pen2At(day) + penF + home - debt + things });
  };
  if (opts.points) snapshot(start, 1);
  if (retireDay > start && retireDay < end) events.push({ date: isoOf(retireDay), age: I.retireAge, kind: 'retire', name: 'Retire' });
  const inPlan = (d: number) => Number.isFinite(d) && d > start && d < end;
  if (inPlan(payoutDay) && (I.pension > 0 || I.pensionOwn + I.pensionEmployer > 0)) events.push({ date: isoOf(payoutDay), age: I.payoutAge, kind: 'payout', name: 'Pension payouts start' });
  const stateEvent: PlanEvent | null = inPlan(stateDay) && I.statePension > 0 ? { date: isoOf(stateDay), age: I.statePensionAge, kind: 'state', name: 'State pension starts' } : null;
  if (stateEvent) events.push(stateEvent);
  kids.forEach((k, i) => { if (inPlan(k)) events.push({ date: isoOf(k), age: ageOn(birth, k), kind: 'child', name: `Child ${i + 1}` }); });
  if (inPlan(togetherDay)) events.push({ date: isoOf(togetherDay), age: ageOn(birth, togetherDay), kind: 'together', name: 'Moving in together', amounts: { savings: Math.max(0, I.partnerSavings ?? 0) } });
  if (P && inPlan(pRetireDay)) events.push({ date: isoOf(pRetireDay), age: ageOn(birth, pRetireDay), kind: 'partner', name: 'Partner stops working' });
  for (let k = 1; k < segs.length; k++) {
    const sg = segs[k], prev = segs[k - 1], c = I.career[sg.step];
    if (sg.from >= retireDay || sg.from >= end || !c) continue;
    if (!sg.paid) events.push({ date: isoOf(sg.from), age: ageOn(birth, sg.from), kind: 'break', name: c.name });
    else if (c.kind === 'job' && sg.step !== prev.step) events.push({ date: isoOf(sg.from), age: ageOn(birth, sg.from), kind: 'job', name: c.name });
  }
  for (let k = 1; k < pSegs.length; k++) {
    const sg = pSegs[k], prev = pSegs[k - 1], c = pWork!.career[sg.step];
    if (sg.from >= pRetireDay || sg.from >= end || !c) continue;
    if (!sg.paid) events.push({ date: isoOf(sg.from), age: ageOn(birth, sg.from), kind: 'pbreak', name: c.name });
    else if (c.kind === 'job' && sg.step !== prev.step) events.push({ date: isoOf(sg.from), age: ageOn(birth, sg.from), kind: 'pjob', name: c.name });
  }

  // guardrails: the share of planned retirement living costs, against the investments the plan expects
  let guard = 1;
  const guardRef = I.spendRule === 'guardrails' ? (opts.guardRef ?? (opts.seed != null ? medianInvestments(inp, I) : null)) : null;
  for (let year = startY; dayFrom(year, 1, 1) < end; year++) {
    const yearStart = Math.max(start, dayFrom(year, 1, 1));
    const retiredYear = yearStart >= retireDay;
    const ref = guardRef && retiredYear ? guardRef[years.length] ?? 0 : 0;
    if (ref > 0) {
      const ratio = (ask + depot) / ref;
      if (ratio < 0.8) guard = Math.max(I.spendFloor, guard * 0.9);
      else if (ratio >= 0.9) guard = Math.min(1, guard * 1.1);
    }
    const age = year - birthY;
    // a couple from the year you move in together (marital status on 31 December): savings and homes held half each
    const couple = togetherDay < Math.min(end, dayFrom(year + 1, 1, 1)), married = marriedEver && couple;
    const f = Math.pow(1 + I.thresholdIndex, year - T.baseYear);
    const dkY = dkRates(year, f), DKR = dkY.R, dkF = dkY.f; // Denmark's amounts this year, and their indexation
    const f27 = Math.pow(1 + I.thresholdIndex, Math.max(0, year - 2027));
    const g = yearsBetween(start, yearStart); // years of growth since the start, as of this year's 1 January
    const pi = Math.pow(1 + I.inflation, g);
    const investR = I.invest * 12 * Math.pow(1 + I.investGrowth, g);
    const livingBase = (I.living * 12 + I.yearly) * pi;
    const statePenR = I.statePension * 12 * pi, rentR = I.rent * 12 * pi;
    // living together: the partner's own costs, and the rent you pay together (when you move in later than today)
    const pLivingR = P ? (Math.max(0, I.partnerLiving ?? 0) * 12 + Math.max(0, I.partnerYearly ?? 0)) * pi : 0;
    const rentTogR = P && togetherDay > start ? Math.max(0, I.rentTogether ?? I.rent) * 12 * pi : rentR;
    const hy = homes.map(emptyHomeYear);
    // yearly cost rates of a home, from its value on 1 January or at purchase
    const setCosts = (s: HomeState) => {
      const h = s.h, pt = sys(h.country).propertyTax(s.value, s.value * h.landShare, h.grundPromille, f, h.use, year, R.id === h.country);
      s.evs = pt.evs; s.grund = pt.grund;
      // amounts from a sales prospectus (Danish public valuations), moving with the home's value from today's price
      const k = h.price > 0 ? s.value / h.price : 1;
      if (h.country === 'dk' && h.evsYear > 0 && h.use !== 'rental') s.evs = h.evsYear * k;
      if (h.country === 'dk' && h.grundYear > 0) s.grund = h.grundYear * k;
      s.running = (h.ownerCosts * 12 + h.utilities * 12) * pi + s.value * h.maintenance;
      s.rent = h.use === 'rental' ? h.rentIncome * 12 * pi : 0;
    };
    homes.forEach(s => { if (s.owned) setCosts(s); });
    // yearly payout rates: ratepension, aldersopsparing and § 53 A over the payout period, livrente until the plan ends
    let penPayR = 0, penLifeR = 0, penFreeR = 0, pen53R = 0, penFR = 0;
    const setPayout = (day: number) => {
      if (day < payoutDay) return;
      penFR = penF / Math.max(1, yearsBetween(day, payoutEnd));
      if (pen <= 0) return;
      penPayR = Math.max(0, pen - pS - pL - pA) / Math.max(1, yearsBetween(day, payoutEnd));
      penLifeR = pL / Math.max(1, yearsBetween(day, end));
      pen53R = pS / Math.max(1, yearsBetween(day, payoutEnd));
      penFreeR = pA / Math.max(1, yearsBetween(day, payoutEnd)) + pen53R;
    };
    setPayout(yearStart);
    let pPayR = 0;
    const setPayoutP = (day: number) => { if (P && day >= pPayoutDay && pen2 > 0) pPayR = pen2 / Math.max(1, yearsBetween(day, pPayoutEnd)); };
    setPayoutP(yearStart);
    const pStateR = P ? I.partnerStatePension * 12 * pi : 0;

    // totals for the year
    let exitTaxYear = 0;
    let kidCostT = 0, benefitT = 0, pSalT = 0, pEmpT = 0, pOwnT = 0, pPayT = 0, pStateT = 0, pDepT = 0, pPayAllT = 0, pLivingT = 0;
    const y0p = pen2, y0F = penF;
    let depFT = 0, payFT = 0;
    let months = 0, salaryT = 0, ownT = 0, empT = 0, penDepT = 0, penPayT = 0, statePenT = 0, statePenEsT = 0, penFreeT = 0, livingT = 0, rentPaidT = 0;
    const useVal = homes.map(() => [0, 0, 0, 0]); // value × time of homes you use: here/abroad, main/second
    let housingFixedT = 0, propTaxT = 0, saleTaxYear = 0, rentalT = 0, rentalSurplusT = 0, withheld = 0;
    let interestPaid = 0, cashInterest = 0, principalPaid = 0, investedYear = 0, withdrawnYear = 0, realisedGain = 0;
    let purchaseCash = 0, saleNet = 0, saleGain = 0, refiCostYear = 0;
    const y0 = { ask, depot, pen, askDep: 0, depotDep: 0, pS };
    let dep53T = 0, pay53T = 0, took53T = 0;
    // room left in the tax-advantaged account under the rules of the country you live in
    const room = () => {
      if (!R.wrapper) return 0;
      const rule = R.wrapperCap(year, f27), cap = rule.cap * (couple && R.id === 'dk' ? 2 : 1); // each of you has an ASK
      return Math.max(0, cap - (rule.basis === 'value' ? ask : rule.basis === 'deposits' ? askDepCum : y0.askDep));
    };
    let askRoom = room(), askTaxPaid = 0;
    // income by country of residence, for taxing a year split by a move
    // homes: the year's average value of those you live in and of second homes, here (in this country) and abroad;
    // let homes' interest and building cost
    interface Bucket { m: number; sal: number; own: number; emp: number; penPay: number; penGain: number; dkSrc: number; alder: number; statePen: number; rental: number; gain: number; pSal: number; pOwn: number; pEmp: number; pPay: number; pState: number; hOH: number; hOA: number; hHH: number; hHA: number; letI: number; letB: number }
    const buckets = new Map<TaxSystemId, Bucket>();
    const bucket = (id: TaxSystemId) => { let b = buckets.get(id); if (!b) { b = { m: 0, sal: 0, own: 0, emp: 0, penPay: 0, penGain: 0, dkSrc: 0, alder: 0, statePen: 0, rental: 0, gain: 0, pSal: 0, pOwn: 0, pEmp: 0, pPay: 0, pState: 0, hOH: 0, hOA: 0, hHH: 0, hHA: 0, letI: 0, letB: 0 }; buckets.set(id, b); } return b; };
    let cb = bucket(R.id);

    const putInvest = (amt: number) => {
      if (amt <= 0) return;
      const a = Math.min(amt, askRoom); askRoom -= a; ask += a; y0.askDep += a; askDepCum += a;
      depot += amt - a; addBasis(amt - a); depotCost += amt - a; y0.depotDep += amt - a; investedYear += amt;
    };
    /** Sells `s` (at most the balance) of the investment account. */
    const sellDepot = (s: number) => {
      // the part taxed when sold realises its gain; the part taxed yearly is taxed on its value at the year's end
      realisedGain += s * (1 - lag) - s * basisR / depot; basisR -= s * basisR / depot; basisL -= s * basisL / depot; depotCost -= s * depotCost / depot;
      // selling shares you left Denmark with repays the deferred exit tax on them
      if (exitD.balance > 0) { const r = repayOnSale(exitD, s, depot); exitD = r.next; cash -= r.repay; exitTaxYear += r.repay; }
      depot -= s; y0.depotDep -= s;
    };
    const takeInvest = (need: number) => { // sell investment account first, then ASK
      let got = 0;
      if (depot > 0) { const s = Math.min(need, depot); sellDepot(s); got += s; }
      if (got < need && ask > 0) { const s = Math.min(need - got, ask); ask -= s; y0.askDep -= s; askDepCum = Math.max(0, askDepCum - s); got += s; }
      withdrawnYear += got; return got;
    };
    // Denmark: today and each 1 January, the investment account moves into the ASK while it has room (shares sold,
    // so a gain on them is taxed that year; the cash goes in at once)
    if (I.fillAsk && R.id === 'dk' && askRoom > 0 && depot > 0) {
      const s = Math.min(askRoom, depot);
      sellDepot(s); askRoom -= s; ask += s; y0.askDep += s; askDepCum += s;
    }

    // Events on a day: sales first (their cash can fund a purchase the same day), then purchases.
    // the § 53 A pension taken out at once and invested in the investment account at its value (its cost for a country
    // that taxes gains when sold). Tax-free while living in Denmark; living abroad, that country taxes it like a
    // payout (Spain: in full as income, or only its growth as an option)
    const take53Out = (): number => {
      if (!s53 || pS <= 0) return 0;
      const took = Math.min(pS, pen);
      if (R.id !== 'dk' && T.id === 'dk') {
        if (R.id === 'es' && I.esFreePayout === 'gain') cb.penGain += took * Math.max(0, 1 - cS / pS);
        else cb.penPay += took;
      }
      pen -= took; pS = 0; cS = 0; loss53 = 0; took53T += took;
      depot += took; addBasis(took); depotCost += took; y0.depotDep += took;
      penFreeR = Math.max(0, penFreeR - pen53R); pen53R = 0;
      return took;
    };
    // the share of a sale's proceeds a new home you live in takes up, bought within two years before or after the sale
    // (at its planned price), anywhere or in one country
    const reinvested = (i: number, day: number, proceeds: number, country?: TaxSystemId) => {
      if (proceeds <= 0) return 1;
      let put = 0;
      homes.forEach((t, j) => {
        if (j === i || t.h.use !== 'home' || !Number.isFinite(t.buyDay) || (country && t.h.country !== country)) return;
        if (Math.abs(t.buyDay - day) <= 2 * 365.25) put += t.h.price * Math.pow(1 + t.h.appreciation, yearsBetween(start, t.buyDay));
      });
      return Math.min(1, put / proceeds);
    };
    const onDay = (day: number) => {
      // moving country: the old country's tax-advantaged account is closed into the investment account
      if (ri + 1 < res.length && res[ri + 1].from === day) {
        const to = sys(res[ri + 1].id);
        const from = R.name.replace(/ \(.*\)$/, '');
        let closeTax = 0, exitTax = 0, exitGain = 0, limit = 0;
        if (R.wrapper && ask > 0) {
          const tax = R.wrapperTax(ask - y0.ask - y0.askDep - askLoss);
          ask -= tax; askTaxPaid += tax; closeTax = tax;
          depot += ask; addBasis(ask); depotCost += askDepCum; y0.depotDep += ask;
          ask = 0; y0.ask = 0; y0.askDep = 0; askDepCum = 0; askLoss = 0;
        }
        // Denmark: leaving with shares worth 100.000 kr or more, their unrealised gains are taxed as if sold,
        // paid now or deferred (henstand) and repaid as those shares are sold
        const shares = depot;
        let deferred = 0;
        if (R.id === 'dk' && to.id !== 'dk') limit = DKR.exitShareLimit * f;
        if (R.id === 'dk' && to.id !== 'dk' && depot >= limit) {
          const gain = depot - basisL - basisR - depotLoss; exitGain = gain;
          exitTax = couple ? 2 * R.shareIncomeTax(Math.max(0, gain) / 2, f, undefined, year) : R.shareIncomeTax(Math.max(0, gain), f, undefined, year);
          if (defers(I)) { deferred = exitTax; exitD = deferOnLeaving(exitD, exitTax, gain, depot); } else { cash -= exitTax; exitTaxYear += exitTax; }
          basisL = depot * lag; basisR = depot * (1 - lag); y0.depot = depot; y0.depotDep = 0; depotLoss = Math.max(0, -gain);
        }
        // a country that taxes gains when sold counts them from what you paid, not from Denmark's taxed values
        // the new country's split: the cost basis is shared out again by its share
        const basis = to.freeAccountMode === 'realisation' ? Math.min(depot, depotCost) : basisL + basisR;
        lag = lagerShare(to); basisL = basis * lag; basisR = basis * (1 - lag);
        // as an option, the § 53 A pension is paid out the day before leaving, while still living in Denmark
        // (tax-free there; Spain does not tax it, as you were not yet resident), and invested in the investment account:
        // its value is what it cost, so later gains count from there
        const took = I.take53 === 'move' && R.id === 'dk' && to.id !== 'dk' && T.id === 'dk' ? take53Out() : 0;
        ri++; R = to; cb = bucket(R.id); askRoom = room();
        events.push({ date: isoOf(day), age: ageAt(day), kind: 'move', name: R.name.replace(/ \(.*\)$/, ''), from, amounts: { askTax: closeTax, exitTax, deferred, shares, gain: exitGain, limit, took53: took } });
      }
      homes.forEach((s, i) => {
        const h = s.h;
        if (!s.owned || s.sellDay !== day) return;
        const net = s.value * (1 - h.sellCostPct), saleCash = net - s.mort - s.bank;
        hy[i].saleNet += saleCash; hy[i].sold = true; hy[i].salePrice += s.value; hy[i].saleCost += s.value * h.sellCostPct;
        saleNet += saleCash; cash += saleCash;
        const years = yearsBetween(Number.isFinite(s.buyDay) ? s.buyDay : start, day);
        const sale: SaleContext = { age: ageAt(day), reinvest: reinvested(i, day, net), reinvestHere: reinvested(i, day, net, h.country), ownedToday: !Number.isFinite(s.buyDay), owners: together(day) ? 2 : 1 };
        const tg = R.taxableSaleGain(h.use, net - s.basis, years, sale); saleGain += tg; cb.gain += tg; hy[i].taxableGain += tg;
        // the home's own country's tax on the sale, paid on the day
        const st = sys(h.country).saleTax?.({ price: s.value, gain: net - s.basis, years, use: h.use, f, resident: R.id === h.country, taxedWhereYouLive: tg > 0, sale }) ?? 0;
        if (st > 0) { cash -= st; saleTaxYear += st; hy[i].saleTax += st; }
        Object.assign(s, { owned: false, value: 0, mort: 0, bank: 0, mortPay: 0, bankPay: 0, ioLeft: 0, evs: 0, grund: 0, running: 0, rent: 0 });
        events.push({ date: isoOf(day), age: ageAt(day), kind: 'sell', name: h.name, amounts: { net: saleCash, price: net / (1 - h.sellCostPct), gain: tg, saleTax: st } });
      });
      homes.forEach((s, i) => {
        const h = s.h;
        if (s.owned || s.buyDay !== day) return;
        const price = h.price * Math.pow(1 + h.appreciation, yearsBetween(start, day));
        s.owned = true; s.value = price;
        s.mort = price * h.mortgagePct;
        s.bank = Math.max(0, price * (1 - h.downPct) - s.mort);
        startLoans(s, h.mortgageTerm * 12, h.ioYears * 12, h.bankTerm * 12, day, end);
        const costs = sys(h.country).closingCosts(price, s.mort + s.bank) + h.otherClosing * (day === yearStart ? pi : priceAt(day));
        const r = hy[i];
        r.liquidBefore = liquid(); r.purchaseCash = price * h.downPct + costs; r.purchasePrice = price; r.bought = true;
        s.basis = price + costs;
        purchaseCash += r.purchaseCash; cash -= r.purchaseCash;
        setCosts(s);
        events.push({ date: isoOf(day), age: ageAt(day), kind: 'buy', name: h.name, amounts: { price, cashOut: r.purchaseCash, loans: s.mort + s.bank } });
      });
      // realkredit rate changes: a variable rate's reset, or refinancing to a new fixed rate
      homes.forEach((s, i) => {
        if (!s.owned || s.mort <= 0) return;
        const reset = s.resets.has(day), refi = s.refiDay === day;
        if (!reset && !refi) return;
        if (refi) {
          s.rate = s.h.refiRate; s.resets.clear();
          const cost = s.h.refiCost * priceAt(day);
          cash -= cost; refiCostYear += cost; hy[i].refi += cost;
          events.push({ date: isoOf(day), age: ageAt(day), kind: 'refi', name: s.h.name, amounts: { cost } });
        } else {
          s.rate = rateRand ? Math.max(-0.005, s.h.rateLater + I.rateVol * rateRand()) : s.h.rateLater;
        }
        s.mortPay = annuity(s.mort, s.rate, Math.max(1, s.mLeft - s.ioLeft));
      });
      if (day === take53Day) {
        const abroad = R.id !== 'dk', took = take53Out();
        if (took > 0) events.push({ date: isoOf(day), age: ageAt(day), kind: 'take53', name: '§ 53 A pension taken out', amounts: { took, abroad: abroad ? 1 : 0 } });
      }
      if (day === payoutDay) setPayout(day);
      if (day === pPayoutDay) setPayoutP(day);
      if (day === togetherDay && day > start) cash += Math.max(0, I.partnerSavings ?? 0);
    };

    for (let m = 1; m <= 12; m++) {
      const monthStart = dayFrom(year, m, 1), monthEnd = dayFrom(year, m + 1, 1);
      if (monthEnd <= start) continue;
      if (monthStart >= end) break;
      const dim = daysInMonth(year, m);
      let a = Math.max(start, monthStart);
      while (a < monthEnd) {
        const isEvent = ei < eventDays.length && eventDays[ei] === a;
        while (ei < eventDays.length && eventDays[ei] <= a) ei++;
        const eventNext = ei < eventDays.length ? eventDays[ei] : Infinity;
        const b = eventNext < monthEnd ? eventNext : monthEnd;
        if (isEvent || a === start) onDay(a);
        const fm = (b - a) / dim;
        months += fm;

        // the regime on this piece
        const working = a < retireDay;
        while (si < segs.length - 1 && segs[si].to <= a) { si++; segYear = -1; }
        const sg = segs[si], employed = working && sg.paid;
        if (employed && segYear !== year) { segYear = year; segSalary = sg.B * Math.pow(1 + sg.g, yearsBetween(sg.anchor, Math.max(sg.anchor, yearStart))); }
        // working abroad: no pension plan there (the contributions are paid as salary: the same total pay), a company
        // plan there, or (still employed from home) today's country's scheme
        const homeAbroad = R.id !== T.id && I.abroadPension === 'home', planThere = R.id !== T.id && I.abroadPension === 'local';
        const asSalary = R.id !== T.id && !homeAbroad && !planThere;
        const base0 = employed ? segSalary : 0;
        const salary = asSalary ? base0 * (1 + sg.emp) : base0, own = asSalary ? 0 : salary * sg.own, emp = asSalary ? 0 : salary * sg.emp;
        const cashSalary = salary - own;
        const depAll = (own + emp) * R.pensionDepositFactor();
        // Spain: plans take at most 10.000 € a year, own and employer together (art. 5.3 TRLPFP); the rest is paid as salary
        const capF = planThere && R.id === 'es' ? ES_2026.planCapEmployer * I.eurDkk * Math.pow(1 + (I.esIndex ?? 0), Math.max(0, year - 2026)) : Infinity;
        const penDeposit = planThere || asSalary ? 0 : depAll, depF = planThere ? Math.min(depAll, capF) : 0, spill = planThere ? depAll - depF : 0;
        // Denmark: a § 53 A scheme takes all contributions, taxed as salary; otherwise aldersopsparing out of
        // your own contribution (capped), the ratepension cap, livrente
        let alder = 0, toLife = 0, to53 = 0;
        if ((R.id === 'dk' || (homeAbroad && T.id === 'dk')) && own + emp > 0 && s53) to53 = own + emp;
        else if (R.id === 'dk' && own + emp > 0) {
          const capA = (yearsBetween(a, stateDay) <= 7 ? DKR.alderCapLate : DKR.alderCap) * dkF;
          alder = Math.min(own, capA, Math.max(0, I.alderYearly ?? 0) * pi);
          const deductible = own + emp - alder;
          toLife = I.pensionPayout === 'life' ? deductible : Math.max(0, deductible - DKR.rateCap * dkF);
        }
        // public pensions: the folkepension by months lived in Denmark, fixed at pension age; Spain's at its claim
        if (a < stateDay && R.id === 'dk') dkPlan += fm;
        if (a >= stateDay && Number.isNaN(folke)) {
          folke = dkOrigin ? folkepensionShare(dkBefore + dkPlan, mState - m15, isoOf(stateDay)) : 1;
          if (stateEvent) stateEvent.amounts = { share: folke, months: Math.round(dkBefore + dkPlan), period: mState - m15, yearly: statePenR * folke, dk: dkOrigin ? 1 : 0 };
        }
        const mi = mIdx(a);
        if (R.id === 'dk' && dkOrigin) dkMonths.add(mi);
        if (!esDone && esOn && R.id === 'es' && employed && a < esClaim67) {
          const base = Math.min(Math.max(salary / 12, EP.minBase * I.eurDkk * priceAt(a)), EP.maxBase * I.eurDkk * priceAt(a) * esExtra(a, EP.maxBaseExtra));
          esBases.set(mi, (esBases.get(mi) ?? 0) + base * fm); esMonths += fm;
        }
        if (!esDone && a >= esClaim65) {
          // months insured in Denmark (lived there from 15) count for the years, the percentage and the pro rata
          const dkM = dkOrigin ? Math.max(0, Math.min(startM, mi) - m15 - abroadBefore) + [...dkMonths].filter(k => k < mi && !esBases.has(k)).length : 0;
          const n = Math.round(esMonths);
          if (a >= esClaim67 || n + dkM >= EP.earlyMonths) {
            esDone = true;
            const fx = I.eurDkk;
            const det = esPensionDetail({
              claim: mi, bases: esBases, esMonths: n, abroadMonths: dkM,
              abroad: k => dkMonths.has(k) || (dkOrigin && k < startM && k >= m15 + abroadBefore),
              price: k => priceAt(mDay(k)), minBase: k => EP.minBase * fx * priceAt(mDay(k)),
              maxPension: EP.maxPension * fx * priceAt(a) * esExtra(a, EP.maxPensionExtra),
            }, ymd(a).y);
            esMonthly = det.monthly;
            if (esMonthly > 0) {
              esClaimDay = a; esPenY = esMonthly * EP.payments / priceAt(a);
              events.push({ date: isoOf(a), age: ageAt(a), kind: 'esPension', name: "Spain's pension starts", amounts: { monthly: esMonthly, yearly: esMonthly * EP.payments, months: n, abroad: dkM, own: det.own ? 1 : 0, capped: det.capped ? 1 : 0, early: a < esClaim67 ? 1 : 0 } });
            }
          }
        }
        // the Spanish pension rises with prices from its claim
        const folkePen = a >= stateDay ? statePenR * folke : 0, esPen = a >= esClaimDay ? esPenY * pi : 0;
        const statePen = folkePen + esPen;
        const penPay = a >= payoutDay ? penPayR + penLifeR : 0, penFree = a >= payoutDay ? penFreeR : 0;
        // aldersopsparing and § 53 A pay out tax-free in Denmark only; living abroad, the country you live in
        // taxes them as pension income (the app does not model Danish withholding or treaties: docs/RATES.md)
        // Spain, as an option: only their growth, as savings income
        const gainOnly = R.id === 'es' && I.esFreePayout === 'gain', p53 = Math.min(pen53R, penFree);
        const penGain = gainOnly ? (penFree - p53) * (pA > 0 ? Math.max(0, 1 - cA / pA) : 0) + p53 * (pS > 0 ? Math.max(0, 1 - cS / pS) : 0) : 0;
        const payF = a >= payoutDay ? penFR : 0;
        const penTaxable = penPay + payF + (R.id === 'dk' || gainOnly ? 0 : penFree), penFreeHere = R.id === 'dk' ? penFree : 0;
        // children at home: their costs, and (living in Denmark) the child benefit by age band
        let kidCost = 0, benefit = 0;
        for (const k of kids) {
          if (k > a || a >= birthday(k, 18)) continue;
          kidCost += I.childCost * 12 * pi;
          if (R.id === 'dk' && I.childBenefit !== 'none') {
            const cb = DKR.childBenefit, age = ageOn(k, a);
            benefit += (age < 3 ? cb.y0 : age < 7 ? cb.y3 : age < 15 ? cb.y7 : cb.y15) * dkF;
          }
        }
        if (benefit > 0) {
          const cb = DKR.childBenefit;
          benefit = Math.max(0, benefit - cb.cut * Math.max(0, salary + emp + penPay + statePen - cb.limit * dkF));
          if (I.childBenefit === 'half') benefit /= 2;
        }
        // the partner's costs: from living together, at the retirement level once they stop working
        const tog = together(a);
        const pLiving = tog ? pLivingR * (a < pRetireDay ? 1 : I.retireSpend * (working ? 1 : guard)) : 0;
        const living = livingBase * (working ? 1 : I.retireSpend * guard) + kidCost + pLiving;
        let rentPaid = tog ? rentTogR : rentR, housingFixed = 0, propTax = 0, rentalIncome = 0, rentalSurplus = 0;
        for (const s of homes) {
          if (!s.owned) continue;
          if (s.h.use === 'home') rentPaid = 0;
          housingFixed += s.running + s.evs + s.grund; propTax += s.evs + s.grund;
          if (s.h.use === 'rental') { rentalIncome += s.rent; rentalSurplus += s.rent - s.running - s.grund; }
        }
        housingFixed += rentPaid;
        // withholding: this year's tax if this piece's income ran all year (last year's capital income)
        const est = estimate(R, cashSalary, own + emp, own, year, penTaxable, statePen, lastNki + saleGain, rentalSurplus, f, alder + to53);
        // the partner: their job and pension run from today; their income is the household's (and taxed in the
        // plan) once you live together. Before, their pension grows on its own.
        // their salary follows their own work segments (breaks unpaid, job changes with their own pay and pension)
        if (P) while (psi < pSegs.length - 1 && pSegs[psi].to <= a) { psi++; pSegYear = -1; }
        const psg = P ? pSegs[psi] : null, pEmployed = !!psg && psg.paid && a < pRetireDay;
        if (pEmployed && pSegYear !== year) { pSegYear = year; pSegSalary = psg!.B * Math.pow(1 + psg!.g, yearsBetween(psg!.anchor, Math.max(psg!.anchor, yearStart))); }
        const pSalAll = pEmployed ? pSegSalary : 0, pPayAll = P && a >= pPayoutDay ? pPayR : 0;
        const pOwnR = psg ? psg.own : 0, pEmpR = psg ? psg.emp : 0;
        const pDep = pSalAll * (pOwnR + pEmpR) * R.pensionDepositFactor();
        const pSal = tog ? pSalAll : 0, pOwn = pSal * pOwnR, pEmp = pSal * pEmpR;
        const pPay = tog ? pPayAll : 0, pState = tog && a >= pStateDay ? pStateR : 0;
        const pEst = tog ? estimateP(R, pSal - pOwn, pOwn + pEmp, pOwn, year, pPay, pState, 0, 0, f, 0) : 0;

        const q = fm / 12;
        cb.m += fm; cb.sal += salary * q; cb.own += own * q; cb.emp += emp * q; cb.penPay += penTaxable * q; cb.penGain += penGain * q;
        // Danish pensions Denmark also taxes while you live in Spain (no treaty): ratepension, livrente, folkepension
        if (R.id === 'es' && T.id === 'dk') cb.dkSrc += (penPay + folkePen) * q; cb.alder += (alder + to53) * q; cb.statePen += statePen * q; cb.rental += rentalSurplus * q;
        cb.pSal += pSal * q; cb.pOwn += pOwn * q; cb.pEmp += pEmp * q; cb.pPay += pPay * q; cb.pState += pState * q;
        pSalT += pSal * q; pOwnT += pOwn * q; pEmpT += pEmp * q; pPayT += pPay * q; pStateT += pState * q; pDepT += pDep * q; pPayAllT += pPayAll * q; pLivingT += pLiving * q;
        salaryT += salary * q; ownT += own * q; empT += emp * q; penDepT += penDeposit * q; penPayT += (penPay + penFree) * q; depFT += depF * q; payFT += payF * q; penFreeT += penFreeHere * q; statePenT += statePen * q; statePenEsT += esPen * q;
        livingT += living * q; kidCostT += kidCost * q; benefitT += benefit * q; rentPaidT += rentPaid * q; housingFixedT += housingFixed * q; propTaxT += propTax * q;
        rentalT += rentalIncome * q; rentalSurplusT += rentalSurplus * q; withheld += (est + pEst) * q;
        for (let i = 0; i < homes.length; i++) {
          const s = homes[i];
          if (!s.owned) continue;
          const r = hy[i];
          r.owned = true; r.months += fm; r.evs += s.evs * q; r.grund += s.grund * q; r.running += s.running * q; r.rentIncome += s.rent * q;
          const here = s.h.country === R.id;
          if (s.h.use === 'home') { if (here) cb.hOH += s.value * q; else cb.hOA += s.value * q; useVal[i][here ? 0 : 1] += s.value * q; }
          else if (s.h.use === 'holiday') { if (here) cb.hHH += s.value * q; else cb.hHA += s.value * q; useVal[i][here ? 2 : 3] += s.value * q; }
          else cb.letB += s.basis * (1 - s.h.landShare) * q;
        }

        const z = shocks ? shocks() : null;
        const re = ret(eqRate, z ? z[0] : null, fm), rp = ret(penRate, z ? z[1] : null, fm);
        ask *= 1 + re; depot *= 1 + re;
        if (exitD.balance > 0) exitD = { ...exitD, part: exitD.part * (1 + re), growth: exitD.growth * (1 + re) }; pen *= 1 + rp; pL *= 1 + rp; pA *= 1 + rp; pS *= 1 + rp; pen2 *= 1 + rp; penF *= 1 + rp;
        if (cash > 0) { const ci = cash * I.cashRate / 12 * fm; cash += ci; cashInterest += ci; }
        cash += (cashSalary + spill + penPay + payF + penFree + statePen + benefit - est + pSal - pOwn + pPay + pState - pEst) / 12 * fm - living / 12 * fm - housingFixed / 12 * fm + rentalIncome / 12 * fm;
        pen += penDeposit / 12 * fm - (penPay + penFree) / 12 * fm;
        penF = Math.max(0, penF + (depF - payF) / 12 * fm);
        pen2 = Math.max(0, pen2 + (pDep - pPayAll) / 12 * fm);
        const dF = R.pensionDepositFactor();
        pL = Math.max(0, pL + (toLife * dF - (a >= payoutDay ? penLifeR : 0)) / 12 * fm);
        const pay53 = a >= payoutDay ? Math.min(pen53R, penFree) : 0;
        const outA = (penFree - pay53) / 12 * fm, out53 = pay53 / 12 * fm;
        if (pA > 0) cA *= Math.max(0, 1 - outA / pA);
        if (pS > 0) cS *= Math.max(0, 1 - out53 / pS);
        cA += alder * dF / 12 * fm; cS += to53 * dF / 12 * fm;
        pA = Math.max(0, pA + (alder * dF - (penFree - pay53)) / 12 * fm);
        pS = Math.max(0, pS + (to53 * dF - pay53) / 12 * fm);
        dep53T += to53 * dF / 12 * fm; pay53T += pay53 / 12 * fm;
        for (let i = 0; i < homes.length; i++) {
          const s = homes[i];
          if (!s.owned) continue;
          const h = s.h, r = hy[i];
          s.value *= 1 + ret(s.growth, z ? z[2] : null, fm); // one national price shock for all homes
          if (s.mort > 0) {
            const full = s.mort * s.rate / 12, int = full * fm, bid = s.mort * h.bidrag / 12 * fm;
            s.mLeft -= fm;
            const prin = s.ioLeft > 1e-9 ? 0 : Math.min(s.mort, Math.max(0, s.mortPay - full) * fm);
            if (s.ioLeft > 1e-9) s.ioLeft -= fm;
            s.mort -= prin; cash -= int + bid + prin;
            r.interest += int; r.bidrag += bid; r.principal += prin;
            interestPaid += int + bid; principalPaid += prin;
            if (h.use === 'rental') cb.letI += int + bid;
          }
          if (s.bank > 0) {
            const full = s.bank * h.bankRate / 12, int = full * fm, prin = Math.min(s.bank, Math.max(0, s.bankPay - full) * fm);
            s.bank -= prin; cash -= int + prin;
            r.interest += int; r.principal += prin;
            interestPaid += int; principalPaid += prin;
            if (h.use === 'rental') cb.letI += int;
          }
        }
        const buffer = I.bufferMonths * (living + housingFixed) / 12;
        const investPlan = employed ? investR : 0;
        if (investPlan > 0) { const amt = Math.min(investPlan / 12 * fm, Math.max(0, cash - buffer)); cash -= amt; putInvest(amt); }
        // retired, the buffer is kept: investments are sold to refill it (while working, pay refills it)
        const keep = a >= retireDay ? buffer : 0;
        if (cash < keep) cash += takeInvest(keep - cash);
        // cash above the buffer is invested in every year, retired too (pension payouts above spending)
        else if (I.sweep && cash > buffer * 1.5) { const amt = cash - buffer; cash -= amt; putInvest(amt); }
        if (cash < -1 && depot + ask < 1) {
          if (ranOut === null) ranOut = age;
          // before retirement it is a cash gap that income may close; after, the money has run out
          if (a < retireDay) { if (gapAge === null) gapAge = age; gapWorst = Math.max(gapWorst, -cash); gapMonths += fm; }
          else if (ranOutRetired === null) ranOutRetired = age;
        }
        a = b;
      }
      if (opts.points && m < 12 && monthEnd < end) snapshot(monthEnd, priceAt(monthEnd));
    }

    // year-end taxes (losses carried forward per account)
    const askNet = (ask - y0.ask - y0.askDep) - askLoss; askLoss = Math.max(0, -askNet);
    // the account pays its tax; if it was emptied during the year, the rest is paid from cash
    const askTaxEnd = R.wrapperTax(askNet), fromAsk = Math.min(Math.max(0, ask), askTaxEnd); ask -= fromAsk; cash -= askTaxEnd - fromAsk;
    const askTax = askTaxEnd + askTaxPaid;
    // the part taxed yearly: its share of the year's growth (value less what was put in and taken out)
    const shareGain = lag * (depot - y0.depot - y0.depotDep) + realisedGain;
    const sNet = shareGain - depotLoss; depotLoss = Math.max(0, -sNet);
    basisL = depot * lag; // taxed up to its value
    // the § 53 A part's return: Danish capital income while you live in Denmark (losses carried forward, as
    // under the PAL method), paid with your income tax; elsewhere that country's rule on pension returns
    const ret53 = pS - y0.pS - dep53T + pay53T + took53T;
    let nki53 = 0, tax53 = 0;
    if (ret53 !== 0 || loss53 > 0) {
      const net = ret53 - loss53; loss53 = Math.max(0, -net);
      if (R.id === 'dk') nki53 = Math.max(0, net);
      else { tax53 = R.pensionReturnTax(net); pS -= tax53; }
    }
    const pNet = (pen - y0.pen - penDepT + penPayT + took53T) - ret53 - palLoss; palLoss = Math.max(0, -pNet);
    // PAL-skat is collected by the pension company, so it follows the scheme's country (today's), not where you
    // live; living outside Denmark you can be exempted from it (form 07.058, an option)
    const palFree = T.id === 'dk' && R.id !== 'dk' && I.palExemptAbroad !== false;
    const palTax = palFree ? 0 : T.pensionReturnTax(pNet);
    const ord = pen - (pS + tax53);
    if (ord > 0) { const keep = Math.max(0, 1 - palTax / ord); pL *= keep; pA *= keep; }
    pen -= palTax + tax53;
    const pNet2 = (pen2 - y0p - pDepT + pPayAllT) - palLoss2; palLoss2 = Math.max(0, -pNet2);
    const palTax2 = P && !palFree ? T.pensionReturnTax(pNet2) : 0;
    pen2 = Math.max(0, pen2 - palTax2);
    // the plan abroad: its return is taxed by the country you live in (Denmark: PAL-skat on foreign schemes; Spain: none)
    const taxF = Math.max(0, R.pensionReturnTax(penF - y0F - depFT + payFT));
    penF = Math.max(0, penF - taxF);
    const nki = cashInterest - interestPaid + nki53; // recurring part; a sale gain is one-off
    // A short first year is taxed as if its income ran all year, then cut to the months covered
    // (the rest of the year's income came before the plan). A sale gain is added on top in full.
    const cover = Math.min(1, months / 12);
    // Income is taxed by the country you lived in when you earned it. Each country's part is taxed as
    // if it ran all year, then cut to its months (as a short first year is). Capital income is shared
    // by months; a sale gain goes to the country you lived in on the day of the sale.
    const act: IncomeTaxResult = { total: 0, am: 0, kommune: 0, state: 0, pi: 0 };
    const imputedT = [0, 0, 0, 0];
    let pTax = 0, interestRelief = 0, capBase = 0, capTax = 0, dkSourceTax = 0;
    const ageEnd = ageOn(birth, dayFrom(year, 12, 31));
    // A couple: what the household owns (savings, homes, loans, lettings) is held half each, so its income is split
    // between the two of you; your pensions and salaries stay each your own. Married, a country's rules for spouses apply.
    const sh = couple ? 0.5 : 1, pAge = P ? ageOn(pBirth, dayFrom(year, 12, 31)) : 0;
    let jointR = false;
    let rooms: (SavingsRoom | undefined)[] = [];
    for (const [id, b] of buckets) {
      const k = Math.min(1, b.m / 12);
      if (k <= 0) continue;
      const Tb = sys(id), frac = months > 0 ? b.m / months : 0;
      interface Shared { nki: number; gain: number; homes: HomeIncome }
      const sh0: Shared = { nki: (cashInterest - interestPaid) * frac, gain: b.gain, homes: { ownHere: b.hOH, ownAbroad: b.hOA, holidayHere: b.hHH, holidayAbroad: b.hHA, letInterest: b.letI, letBuilding: b.letB } };
      const part = (h: HomeIncome, x: number): HomeIncome => ({ ownHere: h.ownHere * x, ownAbroad: h.ownAbroad * x, holidayHere: h.holidayHere * x, holidayAbroad: h.holidayAbroad * x, letInterest: h.letInterest * x, letBuilding: h.letBuilding * x });
      const nkiOwn = nki53 * frac, interestB = cashInterest * frac;
      const you = (kk: number, sv: Shared): IncomeTaxContext => ({ salary: (b.sal - b.own) / kk, pensionContrib: (b.own + b.emp) / kk, pensionOwn: b.own / kk, pensionTaxed: b.alder / kk, year, pensionPay: b.penPay / kk, pensionGain: b.penGain / kk, statePension: b.statePen / kk, nki: (nkiOwn + sv.nki * sh) / kk, capGain: sv.gain * sh, rentalIncome: b.rental * sh / kk, age: ageEnd, interest: interestB * sh / kk, foreignTax: b.dkSrc > 0 ? { tax: dkNonResidentPensionTax(b.dkSrc / kk, f, year), income: b.dkSrc / kk } : undefined, homes: part(sv.homes, sh / kk), kommune: I.kommune, kirke: I.kirke, f });
      const them = (kk: number, sv: Shared): IncomeTaxContext => ({ salary: (b.pSal - b.pOwn) / kk, pensionContrib: (b.pOwn + b.pEmp) / kk, pensionOwn: b.pOwn / kk, year, pensionPay: b.pPay / kk, statePension: b.pState / kk, nki: sv.nki * (1 - sh) / kk, capGain: sv.gain * (1 - sh), rentalIncome: b.rental * (1 - sh) / kk, age: pAge, interest: interestB * (1 - sh) / kk, homes: part(sv.homes, (1 - sh) / kk), kommune: I.kommune, kirke: I.kirke, f });
      /** The household's tax: yours alone, or the couple's (each alone, or by the rules for spouses), and the partner's share of it. */
      interface HH { r: IncomeTaxResult; partner: number; rooms: (SavingsRoom | undefined)[]; joint: boolean }
      const hh = (kk: number, sv: Shared): HH => {
        const ra = Tb.incomeTax(you(kk, sv));
        if (!couple) return { r: ra, partner: 0, rooms: [ra.savings], joint: false };
        const b2 = them(kk, sv), rb = Tb.incomeTax(b2);
        const share = ra.total + rb.total > 0 ? rb.total / (ra.total + rb.total) : 0;
        const each: IncomeTaxResult = { total: ra.total + rb.total, am: ra.am + rb.am, kommune: ra.kommune + rb.kommune, state: ra.state + rb.state, pi: ra.pi + rb.pi, capBase: ra.capBase, capTax: ra.capTax };
        if (married && Tb.couple) {
          const j = Tb.couple.tax(you(kk, sv), b2);
          if (!Tb.couple.optional || j.total < each.total - 1e-6) {
            const jr = { ...j, capBase: j.capBase !== undefined ? j.capBase / 2 : undefined, capTax: j.capTax !== undefined ? j.capTax / 2 : undefined };
            return { r: jr, partner: j.total * share, rooms: j.savings ? [j.savings] : [ra.savings, rb.savings], joint: !!j.savings };
          }
        }
        return { r: each, partner: rb.total, rooms: [ra.savings, rb.savings], joint: false };
      };
      let r: IncomeTaxResult, full: HH, partnerT: number;
      if (k >= 1 - 1e-9) { full = hh(1, sh0); r = { ...full.r }; partnerT = full.partner; }
      else {
        const base = hh(k, { ...sh0, gain: 0 }), withGain = b.gain ? hh(k, sh0) : base;
        full = withGain;
        const sc = (x: 'total' | 'am' | 'kommune' | 'state' | 'pi' | 'capBase' | 'capTax') => (base.r[x] ?? 0) * k + ((withGain.r[x] ?? 0) - (base.r[x] ?? 0));
        r = { total: sc('total'), am: sc('am'), kommune: sc('kommune'), state: sc('state'), pi: sc('pi'), capBase: sc('capBase'), capTax: sc('capTax') };
        partnerT = base.partner * k + (withGain.partner - base.partner);
      }
      // the tax the loan interest saved: the same year taxed again as if it had not been paid
      const intB = interestPaid * frac;
      if (intB > 0) interestRelief += (hh(k, { ...sh0, nki: sh0.nki + intB }).r.total - full.r.total) * k;
      // the tax on the imputed rent of homes you use: the same year taxed again without each kind of home
      if (Tb.imputesHomes) {
        const cats = ['ownHere', 'ownAbroad', 'holidayHere', 'holidayAbroad'] as const;
        cats.forEach((key, c) => {
          if (!(sh0.homes[key] > 0)) return;
          const t = (full.r.total - hh(k, { ...sh0, homes: { ...sh0.homes, [key]: 0 } }).r.total) * k;
          if (t > 0) imputedT[c] += t;
        });
      }
      // Denmark's own tax on those pensions (Spain has credited it above, up to its average rate)
      const dkSrcTax = b.dkSrc > 0 ? dkNonResidentPensionTax(b.dkSrc / k, f, year) * k : 0;
      r.total += dkSrcTax; r.state += dkSrcTax; dkSourceTax += dkSrcTax;
      act.total += r.total; act.am += r.am; act.kommune += r.kommune; act.state += r.state; act.pi += r.pi;
      pTax += partnerT;
      if (id === R.id) { capBase = r.capBase ?? 0; capTax = r.capTax ?? 0; rooms = full.rooms; jointR = full.joint; }
    }
    // gains are taxed where you live at the end of the year; Spain taxes them on top of the year's other savings
    // income (interest, a home sale), after any personal allowance the rest of your income left unused. A couple
    // holds the investments half each (Denmark: married or not, the threshold is in effect doubled); a joint return
    // taxes them together. The exit tax was paid on the day you moved.
    const shareTax = (couple && !jointR
      ? R.shareIncomeTax(sNet / 2, f, rooms[0], year) + R.shareIncomeTax(sNet / 2, f, rooms[1] ?? rooms[0], year)
      : R.shareIncomeTax(sNet, f, rooms[0], year)) + exitTaxYear;
    // a wealth tax where you live on 31 December (Spain, Switzerland), on the balances before this year's taxes are paid.
    // A couple is taxed each on half (the partner's income is taken as like yours for the income cap); a married couple
    // together where the country taxes spouses jointly (Switzerland).
    let wealthTax = 0, wealthTaxFull = 0;
    if (R.wealthTax) {
      const jointW = married && !!R.wealthJoint, share = couple && !jointW ? 0.5 : 1;
      let mainSeen = false;
      const w = R.wealthTax({
        year, f, financial: (cash + ask + depot) * share, pension: pen,
        homes: homes.filter(s => s.owned).map(s => {
          const main = s.h.use === 'home' && !mainSeen; if (main) mainSeen = true;
          return { value: s.value * share, cost: s.basis * share, main, debt: (s.mort + s.bank) * share, here: s.h.country === R.id };
        }),
        income: { base: capBase, tax: capTax }, married: jointW,
      });
      wealthTax = (w.wealth + w.solidarity) / share;
      wealthTaxFull = Math.max(wealthTax, (w.full ?? w.wealth + w.solidarity) / share);
    }
    cash -= shareTax - exitTaxYear + (act.total - withheld) + wealthTax; lastNki = cover > 0 ? nki / cover : 0;
    if (cash < 0) cash += takeInvest(-cash);
    if (purchaseCash > 0 && cash < 0 && -cash > buyShortfall) { buyShortfall = -cash; buyShortfallYear = year; }
    if (pen < 0) pen = 0;
    pS = Math.min(pS, pen); pL = Math.min(pL, pen - pS); pA = Math.min(pA, pen - pS - pL);
    cS = Math.min(cS, pS); cA = Math.min(cA, pA);

    const yearEnd = Math.min(end, dayFrom(year + 1, 1, 1)), deflator = priceAt(yearEnd);
    if (opts.points) snapshot(yearEnd, deflator);
    let home = 0, mort = 0, bank = 0;
    homes.forEach((s, i) => {
      Object.assign(hy[i], { value: s.value, mortgage: s.mort, bankLoan: s.bank });
      if (interestPaid > 0) hy[i].interestRelief = interestRelief * (hy[i].interest + hy[i].bidrag) / interestPaid;
      for (let c = 0; c < 4; c++) if (imputedT[c] > 0 && useVal[i][c] > 0) hy[i].imputedTax += imputedT[c] * useVal[i][c] / homes.reduce((t, _, j) => t + useVal[j][c], 0);
      home += s.value; mort += s.mort; bank += s.bank;
    });
    const debt = mort + bank, equity = home - debt, things = thingsAt(I.things, start, yearEnd);
    years.push({
      year, age, working: yearStart < retireDay, spendLevel: retiredYear ? guard : 1, country: R.id, months, priceIndex: pi, deflator,
      gross: salaryT + empT + pSalT + pEmpT, salary: salaryT + pSalT, pensionContrib: ownT + empT + pOwnT + pEmpT, penPay: penPayT + pPayT + payFT, pensionAbroad: penF, penPayFree: penFreeT, pension53: pS, pension53Return: nki53,
      partnerSalary: pSalT, partnerTax: pTax, partnerLiving: pLivingT, exitTax: exitTaxYear, exitDeferred: exitD.balance, childCost: kidCostT, childBenefit: benefitT, statePen: statePenT + pStateT, statePenEs: statePenEsT,
      incomeTax: act.total, am: act.am, shareTax, askTax, palTax: palTax + (pen2At(yearEnd) > 0 ? palTax2 : 0) + taxF, propTax: propTaxT + saleTaxYear, wealthTax, wealthTaxFull, dkSourceTax,
      housing: housingFixedT + interestPaid + principalPaid + refiCostYear, interestPaid, interestRelief, principalPaid, rentPaid: rentPaidT, rentalIncome: rentalT,
      living: livingT, invested: investedYear, withdrawn: withdrawnYear, purchaseCash, saleNet,
      cash, ask, depot, pension: pen + pen2At(yearEnd) + penF, home, mortgage: mort, bankLoan: bank, debt, equity, things,
      netWorth: cash + ask + depot + pen + pen2At(yearEnd) + penF + equity + things, liquid: cash + ask + depot, homes: hy,
    });
  }
  events.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  return { years, ranOut, ranOutRetired, gap: gapAge === null ? null : { age: gapAge, worst: gapWorst, months: gapMonths }, points, events, buyShortfall, buyShortfallYear, inputs: I };
}
