import type { Inputs, RunResult, YearRow } from './types';
import { DEFAULTS } from './defaults';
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
 * Correlated monthly shocks for stocks and pension: one shared market shock Z drives stocks, and the
 * pension shock is ρ·Z plus its own noise √(1−ρ²)·ε. Both are standard normal and corr = ρ.
 */
export function correlatedShocks(randn: () => number, rho: number): () => [number, number] {
  const r = Math.max(-1, Math.min(1, rho)), k = Math.sqrt(1 - r * r);
  return () => { const z = randn(), e = randn(); return [z, r * z + k * e]; };
}

export interface RunOptions { seed?: number }

/**
 * Monthly simulation. Without a seed it follows the median market path;
 * with a seed it draws lognormal monthly returns with correlated stock/pension shocks (for Monte Carlo).
 */
export function run(inp: Partial<Inputs>, opts: RunOptions = {}): RunResult {
  const I: Inputs = { ...DEFAULTS, ...inp };
  const T = getTaxSystem(I);
  const shocks = opts.seed != null ? correlatedShocks(rngNormal(opts.seed), I.retCorr) : null;
  // Monthly return. Without shocks: the median path. With a shock z: lognormal with the same median.
  const mRet = (mu: number, vol: number, z: number | null) => {
    if (z === null) return Math.pow(1 + mu, 1 / 12) - 1;
    return Math.exp(Math.log(1 + mu) / 12 + vol / Math.sqrt(12) * z) - 1;
  };

  let cash = I.cash, ask = I.ask, depot = I.depot, pen = I.pension;
  let depotBasis = I.depot, askDepCum = I.ask;
  let askLoss = 0, depotLoss = 0, palLoss = 0;
  let home = 0, mort = 0, bank = 0, mortPay = 0, bankPay = 0, mortMonthsLeft = 0;
  let lastNki = 0, ranOut: number | null = null, buyShortfall = 0;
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

    let purchaseCash = 0;
    if (I.buy && year === I.buyYear) {
      home = I.price;
      mort = I.price * I.mortgagePct;
      bank = Math.max(0, I.price * (1 - I.downPct) - mort);
      mortMonthsLeft = I.mortgageTerm * 12;
      mortPay = annuity(mort, I.mortgageRate, mortMonthsLeft - I.ioYears * 12);
      bankPay = annuity(bank, I.bankRate, I.bankTerm * 12);
      purchaseCash = I.price * I.downPct + T.closingCosts(I.price, mort + bank) + I.otherClosing;
      cash -= purchaseCash;
    }
    const owns = home > 0;
    const ptax = owns ? T.propertyTax(home, home * I.landShare, I.grundPromille, f) : { evs: 0, grund: 0 };
    const housingFixed = owns
      ? (I.ownerCosts * 12 + I.utilities * 12) * pi + home * I.maintenance + ptax.evs + ptax.grund
      : I.rent * 12 * pi;

    // withhold monthly on an estimate (last year's capital income); true up at year end
    const taxCtx = (nki: number) => ({ salary: cashSalary, pensionContrib: own + emp, pensionPay: penPay, statePension: statePen, nki, kommune: I.kommune, kirke: I.kirke, f });
    const est = T.incomeTax(taxCtx(lastNki));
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
      if (owns) home *= Math.pow(1 + I.appreciation, 1 / 12);

      cash += netMonthly - living / 12 - housingFixed / 12;
      pen += penDeposit / 12 - penPay / 12;
      if (mort > 0) {
        const int = mort * I.mortgageRate / 12, bid = mort * I.bidrag / 12;
        const inIO = (I.mortgageTerm * 12 - mortMonthsLeft) < I.ioYears * 12;
        const prin = inIO ? 0 : Math.min(mort, Math.max(0, mortPay - int));
        mort -= prin; mortMonthsLeft--; cash -= int + bid + prin; interestPaid += int + bid; principalPaid += prin;
      }
      if (bank > 0) {
        const int = bank * I.bankRate / 12, prin = Math.min(bank, Math.max(0, bankPay - int));
        bank -= prin; cash -= int + prin; interestPaid += int; principalPaid += prin;
      }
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
    const nki = cashInterest - interestPaid;
    const act = T.incomeTax(taxCtx(nki));
    cash -= shareTax + (act.total - est.total); lastNki = nki;
    if (cash < 0) cash += takeInvest(-cash);
    if (I.buy && year === I.buyYear && cash < 0) buyShortfall = -cash;
    if (pen < 0) pen = 0;

    const debt = mort + bank, equity = home - debt;
    years.push({
      year, age, working, deflator: pi,
      gross: salary + emp, salary, pensionContrib: own + emp, penPay, statePen,
      incomeTax: act.total, am: act.am, shareTax, askTax, palTax, propTax: ptax.evs + ptax.grund,
      housing: housingFixed + interestPaid + principalPaid, interestPaid, principalPaid,
      living, invested: investedYear, withdrawn: withdrawnYear, purchaseCash,
      cash, ask, depot, pension: pen, home, mortgage: mort, bankLoan: bank, debt, equity,
      netWorth: cash + ask + depot + pen + equity, liquid: cash + ask + depot,
    });
  }
  return { years, ranOut, buyShortfall, inputs: I };
}
