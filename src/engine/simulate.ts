import type { Home, HomeYear, Inputs, RunResult, YearRow } from './types';
import { DEFAULTS, HOME_DEFAULTS } from './defaults';
import { getTaxSystem } from './tax';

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

export interface RunOptions { seed?: number }

/** A home's state during the run. */
interface HomeState {
  h: Home; owned: boolean; value: number; mort: number; bank: number;
  mortPay: number; bankPay: number; ioLeft: number; basis: number;
}

/** Starts the loans on a home: monthly annuity payments after any interest-only months. */
function startLoans(s: HomeState, mortMonths: number, ioMonths: number, bankMonths: number): void {
  s.ioLeft = ioMonths;
  s.mortPay = annuity(s.mort, s.h.mortgageRate, mortMonths - ioMonths);
  s.bankPay = annuity(s.bank, s.h.bankRate, bankMonths);
}

const emptyHomeYear = (): HomeYear => ({
  owned: false, value: 0, mortgage: 0, bankLoan: 0, interest: 0, bidrag: 0, principal: 0,
  evs: 0, grund: 0, running: 0, rentIncome: 0, purchaseCash: 0, purchasePrice: 0, saleNet: 0, bought: false, sold: false,
});

/**
 * Monthly simulation. Without a seed it follows the median market path;
 * with a seed it draws lognormal monthly returns with correlated stock/pension shocks (for Monte Carlo).
 */
export function run(inp: Partial<Inputs>, opts: RunOptions = {}): RunResult {
  const I: Inputs = { ...DEFAULTS, ...inp };
  I.homes = (I.homes ?? []).map(h => ({ ...HOME_DEFAULTS, ...h }));
  const T = getTaxSystem(I);
  const shocks = opts.seed != null ? correlatedShocks(rngNormal(opts.seed), I.retCorr, I.homeCorr) : null;
  // Monthly return. Without shocks: the median path. With a shock z: lognormal with the same median.
  const mRet = (mu: number, vol: number, z: number | null) => {
    if (z === null) return Math.pow(1 + mu, 1 / 12) - 1;
    return Math.exp(Math.log(1 + mu) / 12 + vol / Math.sqrt(12) * z) - 1;
  };

  let cash = I.cash, ask = I.ask, depot = I.depot, pen = I.pension;
  let depotBasis = I.depot, askDepCum = I.ask;
  let askLoss = 0, depotLoss = 0, palLoss = 0;
  let lastNki = 0, ranOut: number | null = null, buyShortfall = 0, buyShortfallYear: number | null = null;
  const homes: HomeState[] = I.homes.map(h => {
    const s: HomeState = { h, owned: false, value: 0, mort: 0, bank: 0, mortPay: 0, bankPay: 0, ioLeft: 0, basis: 0 };
    if (h.ownedNow) {
      Object.assign(s, { owned: true, value: h.price, mort: h.mortgageDebt, bank: h.bankDebt, basis: h.basis > 0 ? h.basis : h.price });
      startLoans(s, h.mortgageTerm * 12, h.ioYears * 12, h.bankTerm * 12);
    }
    return s;
  });
  const years: YearRow[] = [];
  const nYears = I.endAge - I.startAge + 1;

  for (let y = 0; y < nYears; y++) {
    const year = I.startYear + y, age = I.startAge + y;
    const f = Math.pow(1 + I.thresholdIndex, year - T.baseYear);
    const f27 = Math.pow(1 + I.thresholdIndex, Math.max(0, year - 2027));
    const pi = Math.pow(1 + I.inflation, y);
    const working = age < I.retireAge;
    const salary = working ? I.salary * Math.pow(1 + I.salaryGrowth, y) : 0;
    const own = salary * I.pensionOwn, emp = salary * I.pensionEmployer;
    const cashSalary = salary - own;
    const penDeposit = (own + emp) * T.pensionDepositFactor();
    const spendFactor = working ? 1 : I.retireSpend;
    const living = (I.living * 12 + I.yearly) * pi * spendFactor;
    const investPlan = working ? I.invest * 12 * Math.pow(1 + I.investGrowth, y) : 0;
    const statePen = age >= I.statePensionAge ? I.statePension * 12 * pi : 0;

    let penPay = 0;
    if (age >= I.payoutAge && pen > 0) penPay = pen / Math.max(1, I.payoutAge + I.payoutYears - age);

    // housing events on 1 January: sales first (their cash can fund a purchase the same year), then purchases
    const hy = homes.map(emptyHomeYear);
    let purchaseCash = 0, saleNet = 0, saleGain = 0;
    homes.forEach((s, i) => {
      const h = s.h;
      if (!s.owned || !h.sell || year !== h.sellYear) return;
      const net = s.value * (1 - h.sellCostPct);
      hy[i].saleNet = net - s.mort - s.bank; hy[i].sold = true;
      saleNet += hy[i].saleNet; cash += hy[i].saleNet;
      if (T.saleGainTaxable(h.use)) saleGain += net - s.basis;
      Object.assign(s, { owned: false, value: 0, mort: 0, bank: 0, mortPay: 0, bankPay: 0, ioLeft: 0 });
    });
    homes.forEach((s, i) => {
      const h = s.h;
      if (h.ownedNow || s.owned || year !== h.buyYear) return;
      const price = h.price * Math.pow(1 + h.appreciation, year - I.startYear);
      s.owned = true; s.value = price;
      s.mort = price * h.mortgagePct;
      s.bank = Math.max(0, price * (1 - h.downPct) - s.mort);
      startLoans(s, h.mortgageTerm * 12, h.ioYears * 12, h.bankTerm * 12);
      const costs = T.closingCosts(price, s.mort + s.bank) + h.otherClosing * pi;
      hy[i].purchaseCash = price * h.downPct + costs; hy[i].purchasePrice = price; hy[i].bought = true;
      s.basis = price + costs;
      purchaseCash += hy[i].purchaseCash; cash -= hy[i].purchaseCash;
    });

    // yearly costs at the start-of-year value; rent only while you live in no home you own
    const livesInOwnHome = homes.some(s => s.owned && s.h.use === 'home');
    const rentPaid = livesInOwnHome ? 0 : I.rent * 12 * pi;
    let housingFixed = rentPaid, propTax = 0, rentalIncome = 0, rentalSurplus = 0;
    homes.forEach((s, i) => {
      if (!s.owned) return;
      const h = s.h;
      const pt = T.propertyTax(s.value, s.value * h.landShare, h.grundPromille, f, h.use);
      const running = (h.ownerCosts * 12 + h.utilities * 12) * pi + s.value * h.maintenance;
      Object.assign(hy[i], { owned: true, evs: pt.evs, grund: pt.grund, running });
      housingFixed += running + pt.evs + pt.grund; propTax += pt.evs + pt.grund;
      if (h.use === 'rental') {
        const inc = h.rentIncome * 12 * pi;
        hy[i].rentIncome = inc; rentalIncome += inc;
        rentalSurplus += inc - running - pt.grund; // letting costs are deductible; interest goes to capital income
      }
    });

    // withhold monthly on an estimate (last year's capital income); true up at year end
    const taxCtx = (nki: number) => ({ salary: cashSalary, pensionContrib: own + emp, pensionPay: penPay, statePension: statePen, nki, rentalIncome: rentalSurplus, kommune: I.kommune, kirke: I.kirke, f });
    const est = T.incomeTax(taxCtx(lastNki + saleGain));
    const netMonthly = (cashSalary + penPay + statePen - est.total) / 12;

    const y0 = { ask, depot, pen, askDep: 0, depotDep: 0 };
    let interestPaid = 0, cashInterest = 0, principalPaid = 0, investedYear = 0, withdrawnYear = 0, realisedGain = 0;
    const capRule = T.wrapperCap(year, f27);
    let askRoom = capRule.basis === 'value' ? Math.max(0, capRule.cap - ask) : Math.max(0, capRule.cap - askDepCum);

    const putInvest = (amt: number) => {
      if (amt <= 0) return;
      const a = Math.min(amt, askRoom); askRoom -= a; ask += a; y0.askDep += a; askDepCum += a;
      depot += amt - a; depotBasis += amt - a; y0.depotDep += amt - a; investedYear += amt;
    };
    const takeInvest = (need: number) => { // sell free account first, then ASK
      let got = 0;
      if (depot > 0) {
        const s = Math.min(need, depot);
        if (I.depotMode === 'realisation') { realisedGain += s * (1 - depotBasis / depot); depotBasis -= s * depotBasis / depot; }
        else depotBasis = Math.max(0, depotBasis - s);
        depot -= s; y0.depotDep -= s; got += s;
      }
      if (got < need && ask > 0) { const s = Math.min(need - got, ask); ask -= s; y0.askDep -= s; askDepCum = Math.max(0, askDepCum - s); got += s; }
      withdrawnYear += got; return got;
    };

    for (let m = 0; m < 12; m++) {
      const z = shocks ? shocks() : null;
      const re = mRet(I.eqReturn, I.eqVol, z ? z[0] : null), rp = mRet(I.penReturn, I.penVol, z ? z[1] : null);
      ask *= 1 + re; depot *= 1 + re; pen *= 1 + rp;
      if (cash > 0) { const ci = cash * I.cashRate / 12; cash += ci; cashInterest += ci; }
      cash += netMonthly - living / 12 - housingFixed / 12 + rentalIncome / 12;
      pen += penDeposit / 12 - penPay / 12;
      homes.forEach((s, i) => {
        if (!s.owned) return;
        const h = s.h, r = hy[i];
        s.value *= z ? 1 + mRet(h.appreciation, I.homeVol, z[2]) : Math.pow(1 + h.appreciation, 1 / 12); // one national price shock for all homes
        if (s.mort > 0) {
          const int = s.mort * h.mortgageRate / 12, bid = s.mort * h.bidrag / 12;
          const prin = s.ioLeft > 0 ? 0 : Math.min(s.mort, Math.max(0, s.mortPay - int));
          if (s.ioLeft > 0) s.ioLeft--;
          s.mort -= prin; cash -= int + bid + prin;
          r.interest += int; r.bidrag += bid; r.principal += prin;
          interestPaid += int + bid; principalPaid += prin;
        }
        if (s.bank > 0) {
          const int = s.bank * h.bankRate / 12, prin = Math.min(s.bank, Math.max(0, s.bankPay - int));
          s.bank -= prin; cash -= int + prin;
          r.interest += int; r.principal += prin;
          interestPaid += int; principalPaid += prin;
        }
      });
      const buffer = I.bufferMonths * (living + housingFixed) / 12;
      if (investPlan > 0) { const amt = Math.min(investPlan / 12, Math.max(0, cash - buffer)); cash -= amt; putInvest(amt); }
      if (cash < 0) cash += takeInvest(-cash);
      else if (I.sweep && working && cash > buffer * 1.5) { const amt = cash - buffer; cash -= amt; putInvest(amt); }
      if (cash < -1 && ranOut === null && depot + ask < 1) ranOut = age;
    }

    // year-end taxes (losses carried forward per account)
    const askNet = (ask - y0.ask - y0.askDep) - askLoss; askLoss = Math.max(0, -askNet);
    const askTax = T.wrapperTax(askNet); ask -= askTax;
    const shareGain = I.depotMode === 'lager' ? depot - y0.depot - y0.depotDep : realisedGain;
    const sNet = shareGain - depotLoss; depotLoss = Math.max(0, -sNet);
    const shareTax = T.shareIncomeTax(sNet, f);
    const pNet = (pen - y0.pen - penDeposit + penPay) - palLoss; palLoss = Math.max(0, -pNet);
    const palTax = T.pensionReturnTax(pNet); pen -= palTax;
    const nki = cashInterest - interestPaid; // recurring part; a sale gain is one-off
    const act = T.incomeTax(taxCtx(nki + saleGain));
    cash -= shareTax + (act.total - est.total); lastNki = nki;
    if (cash < 0) cash += takeInvest(-cash);
    if (purchaseCash > 0 && cash < 0 && -cash > buyShortfall) { buyShortfall = -cash; buyShortfallYear = year; }
    if (pen < 0) pen = 0;

    let home = 0, mort = 0, bank = 0;
    homes.forEach((s, i) => {
      Object.assign(hy[i], { value: s.value, mortgage: s.mort, bankLoan: s.bank });
      home += s.value; mort += s.mort; bank += s.bank;
    });
    const debt = mort + bank, equity = home - debt;
    years.push({
      year, age, working, deflator: pi,
      gross: salary + emp, salary, pensionContrib: own + emp, penPay, statePen,
      incomeTax: act.total, am: act.am, shareTax, askTax, palTax, propTax,
      housing: housingFixed + interestPaid + principalPaid, interestPaid, principalPaid, rentPaid, rentalIncome,
      living, invested: investedYear, withdrawn: withdrawnYear, purchaseCash, saleNet,
      cash, ask, depot, pension: pen, home, mortgage: mort, bankLoan: bank, debt, equity,
      netWorth: cash + ask + depot + pen + equity, liquid: cash + ask + depot, homes: hy,
    });
  }
  return { years, ranOut, buyShortfall, buyShortfallYear, inputs: I };
}
