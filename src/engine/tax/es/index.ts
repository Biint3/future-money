import type { HomeIncome, IncomeTaxContext, IncomeTaxResult, TaxSystem } from '../../types';
import { progressive } from '../brackets';
import { ES_2026 as R, type EsRegion } from './rates-2026';

/** Reducción por rendimientos del trabajo (art. 20 LIRPF) on net work income `rn`, in euros. */
export function esWorkReduction(rn: number): number {
  const r = R.red;
  if (rn <= 0) return 0;
  const x = rn <= r.lo ? r.max : rn <= r.mid ? r.max - r.slope1 * (rn - r.lo) : rn < r.hi ? r.base2 - r.slope2 * (rn - r.mid) : 0;
  return Math.min(rn, Math.max(0, x));
}

/** Mínimo personal by age on 31 December (art. 57 LIRPF), in euros: the state's, or a region's own for its half. */
export function esMinimo(age?: number, m: { base: number; over65: number; over75: number } = R.minimo): number {
  return m.base + (age !== undefined && age >= 65 ? m.over65 : 0) + (age !== undefined && age >= 75 ? m.over75 : 0);
}

/**
 * Imputed income on second homes not let (art. 85 LIRPF) in euros, on their valor catastral together: 1,1% to 2026,
 * then RDL 29/2026's marginal scale.
 */
export function esImputed(catastral: number, year: number = R.baseYear): number {
  if (catastral <= 0) return 0;
  return year >= 2027 ? progressive(catastral, R.imputed2027) : catastral * R.imputed;
}

/**
 * Net income from letting homes as tenants' homes, in the same currency as the inputs: the surplus after running costs
 * and property taxes, less loan interest (at most the rent left) and 3% of the buildings' cost; a positive net halved.
 */
export function esLetIncome(surplus: number, h?: HomeIncome): number {
  if (!h || (surplus === 0 && h.letBuilding === 0)) return surplus;
  const net = surplus - Math.min(h.letInterest, Math.max(0, surplus)) - R.letAmortisation * h.letBuilding;
  return net > 0 ? net * (1 - R.letReduction) : net;
}

/** Employee social security in euros: 6,5% up to the maximum base, then the solidarity contribution's bands. */
export function esSocialSecurity(gross: number): number {
  if (gross <= 0) return 0;
  const max = R.ssMaxBase, over = Math.max(0, gross - max);
  let sol = 0, lo = 0;
  for (const [upTo, rate] of R.ssSolidarity) {
    const hi = upTo * max;
    sol += rate * Math.max(0, Math.min(over, hi) - lo);
    lo = hi;
  }
  return R.ssEmployee * Math.min(gross, max) + sol;
}

/** Spain's wealth taxes on a resident's net wealth, in euros (Ley 19/1991; Ley 38/2022 art. 3). */
export function esWealthTax(o: {
  region: EsRegion; financial: number; pension: number; homes: { value: number; cost: number; main: boolean; debt: number }[];
  /** The income tax bases and their tax for the límite conjunto (gains on assets held over a year left out). */
  capBase: number; capTax: number;
}): { wealth: number; solidarity: number; base: number; full: number } {
  const W = R.wealth;
  // homes at the highest of valor catastral and acquisition cost; the main home exempt up to 300.000 €, and its
  // loan deductible only in the share of the home that is not exempt
  let homes = 0, debts = 0;
  for (const h of o.homes) {
    const v = Math.max(h.cost, h.value * W.cadastralOfMarket);
    const exempt = h.main ? Math.min(W.mainHome, v) : 0;
    homes += v - exempt;
    debts += v > 0 ? h.debt * (v - exempt) / v : 0;
  }
  const net = Math.max(0, o.financial + o.pension + homes - debts);
  const scale = o.region === 'catalonia' ? W.catalonia : W.state;
  const ip = progressive(Math.max(0, net - W.minimo[o.region]), scale);
  // límite conjunto: income tax + wealth tax at most 60% of the income tax bases, the wealth tax cut at most 80%
  const room = W.capShare * o.capBase - o.capTax;
  const ipCapped = Math.min(ip, Math.max(W.minPay * ip, room));
  const wealth = ipCapped * (1 - W.bonus[o.region]);
  // the solidarity tax on large fortunes: its own scale, the same cap (counting the wealth tax), less the wealth tax paid
  const S = R.solidarity, q = progressive(Math.max(0, net - S.minimo), S.scale);
  const qCapped = Math.min(q, Math.max(W.minPay * q, room - wealth));
  // without the cap, for saying how much it took off
  const fullWealth = ip * (1 - W.bonus[o.region]);
  return { wealth, solidarity: Math.max(0, qCapped - wealth), base: net, full: fullWealth + Math.max(0, q - fullWealth) };
}

/**
 * Spain (territorio común), resident and single. Amounts arrive in DKK; `fx` is DKK per euro.
 * Salary, pensions and the public pension are work income on the general scale; interest and gains
 * are on the savings scale. No tax-advantaged account; funds are taxed when sold. Each half of the
 * tax (state, region) subtracts its own mínimo.
 */
export function makeES(o: { fx: number; region: EsRegion; pensionInWealth?: boolean; index?: number }): TaxSystem {
  const region: EsRegion = o.region in R.regional ? o.region : 'other';
  // Spain's thresholds move only when a law moves them: by `index` a year from 2026 (the general indexation `f` when
  // no index or year is given). Social security limits rise every year by law, so they keep `f`.
  const g = (f: number, year?: number) => (o.index === undefined || year === undefined ? f : Math.pow(1 + o.index, Math.max(0, year - R.baseYear)));
  const regScale = R.regional[region], regMin = R.regionalMinimo[region];
  /** The income tax of one person, or of a married couple's joint return (`joint`, two people). */
  const calc = (cs: IncomeTaxContext[], joint: boolean): IncomeTaxResult => {
    const c = cs[0], s = o.fx * g(c.f, c.year), sSS = o.fx * c.f;
    let ss = 0, gross = 0, emp = 0, workNet = 0, plan = 0, rental = 0, interest = 0, gain = 0, penGain = 0, ftTax = 0, ftIncome = 0;
    for (const p of cs) {
      const own = p.pensionOwn ?? 0, e = Math.max(0, p.pensionContrib - own), gr = p.salary + own;
      const ssP = esSocialSecurity(gr / sSS) * sSS;
      // work income: salary with the employer's plan contribution (income in kind), pensions, public pension
      const work = gr + e + p.pensionPay + p.statePension;
      const wn = Math.max(0, work - ssP - Math.min(R.otrosGastos * s, work));
      ss += ssP; gross += gr; emp += e; workNet += wn;
      // pension plan contributions reduce the general base, within each person's caps
      plan += Math.min(own + e, (e > 0 ? R.planCapEmployer : R.planCap) * s, 0.3 * wn);
      // interest received is savings income; mortgage interest paid is not deductible (homes bought since 2013);
      // the growth part of a pension payout taxed as capital income (an option for Danish tax-free payouts) too
      // letting income after its deductions and reduction; plus the imputed income on second homes (here or abroad)
      const imputed = p.homes ? esImputed(R.catastralOfMarket * (p.homes.holidayHere + p.homes.holidayAbroad) / s, p.year) * s : 0;
      rental += esLetIncome(p.rentalIncome ?? 0, p.homes) + imputed; gain += p.capGain ?? 0; interest += Math.max(0, p.interest ?? p.nki);
      penGain += Math.max(0, p.pensionGain ?? 0);
      if (p.foreignTax) { ftTax += p.foreignTax.tax; ftIncome += p.foreignTax.income; }
    }
    const other = Math.max(0, rental) + interest + gain + penGain;
    // the reduction for work income: one for a joint return, on the couple's work income together
    const red = other <= R.red.otherIncomeMax * s ? esWorkReduction(workNet / s) * s : 0;
    let base = Math.max(0, workNet - red + rental - plan);
    // a joint return: 3.400 € off the general base, what it leaves off the savings base
    const jr = joint ? R.jointReduction * s : 0, jrG = Math.min(base, jr), jrS = jr - jrG;
    base -= jrG;
    // each half taxes the base on its scale less the same scale on its mínimo; what the general base leaves of a
    // mínimo is set against the savings base (art. 56.2). A joint return has one mínimo, with each spouse's age increase.
    const ageUp = (m: { base: number; over65: number; over75: number }) => cs.reduce((t, p) => t + esMinimo(p.age, m) - m.base, m.base);
    const mS = ageUp(R.minimo) * s, mR = ageUp(regMin) * s;
    const half = (x: number, sc: readonly (readonly [number, number])[], m: number) => progressive(x, sc, s) - progressive(Math.min(m, x), sc, s);
    let general = Math.max(0, half(base, R.stateScale, mS)) + Math.max(0, half(base, regScale, mR));
    const leftS = Math.max(0, mS - base), leftR = Math.max(0, mR - base);
    const savTax = (x: number) => (half(x, R.savings, leftS) + half(x, R.savings, leftR)) / 2;
    // employees on low pay: the 2026 credit (DA 61ª), at most the tax on work income (not on a joint return)
    const k = R.smiCredit, wg = gross + emp;
    if (!joint && c.salary > 0 && other <= k.otherIncomeMax * s) general = Math.max(0, general - Math.max(0, Math.min(general, k.max * s - k.taper * Math.max(0, wg - k.from * s))));
    // Danish tax on income Spain also taxes: credited up to Spain's average rate on that income (art. 80)
    if (ftTax > 0 && base > 0) general = Math.max(0, general - Math.min(ftTax, general / base * Math.min(base, ftIncome)));
    const sav = Math.max(0, interest + gain + penGain - jrS), savings = savTax(sav);
    // the wealth tax's income cap counts the bases and their tax, leaving out gains on assets held over a year
    // (a home sale's gain is taken as such)
    const capBase = Math.max(0, workNet - red + rental) + interest + penGain, capTax = general + savTax(Math.max(0, interest + penGain - jrS));
    return { total: ss + general + savings, am: ss, kommune: 0, state: general + savings, pi: base, capBase, capTax, savings: { savings: sav, allowance: leftS, allowance2: leftR } };
  };
  return {
    id: 'es',
    name: 'Spain (2026 rules)',
    baseYear: R.baseYear,
    wrapper: null,
    freeAccountMode: 'realisation',
    imputesHomes: true,

    incomeTax: c => calc([c], false),
    // Married couples may file one joint return (tributación conjunta, arts. 82–84): their incomes on one scale,
    // one mínimo personal (with each spouse's age increases) and 3.400 € off the base. It pays only when one of
    // them earns little; the lower of the two ways is taken each year.
    couple: { optional: true, tax: (a, b) => calc([a, b], true) },
    // gains are taxed on top of the year's other savings income, on the same scale, after any unused mínimo
    shareIncomeTax: (gain, f, other, year) => {
      const s = o.fx * g(f, year), x = Math.max(0, other?.savings ?? 0), aS = Math.max(0, other?.allowance ?? 0), aR = Math.max(0, other?.allowance2 ?? aS);
      const t = (y: number) => (progressive(y, R.savings, s) * 2 - progressive(Math.min(aS, y), R.savings, s) - progressive(Math.min(aR, y), R.savings, s)) / 2;
      return t(x + Math.max(0, gain)) - t(x);
    },
    wrapperTax: () => 0,
    wrapperCap: () => ({ cap: 0, basis: 'value' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    // IBI on the valor catastral; a non-resident also pays IRNR on a second home's imputed income (art. 24.5 TRLIRNR)
    propertyTax: (value, _land, _p, _f, use, _year, resident = true) => ({
      evs: !resident && use === 'holiday' ? R.irnr * R.imputed * R.catastralOfMarket * value : 0,
      grund: value * R.catastralOfMarket * R.ibi,
    }),
    // a main home lived in for 3 years: exempt from 65 (art. 33.4.b), otherwise in the share reinvested in a new main
    // home within two years before or after (art. 38.1 LIRPF, art. 41 RIRPF); any other gain is savings income
    taxableSaleGain: (use, gain, years = 0, sale) => {
      if (use !== 'home' || gain <= 0) return gain;
      if (!sale) return 0;
      if (!sale.ownedToday && years < 3) return gain;
      return sale.age >= 65 ? 0 : gain * (1 - sale.reinvest);
    },
    // the seller's plusvalía municipal when there is a gain; a non-resident's gain taxed at 19% (the buyer withholds 3%
    // on account), unless the country you live in taxes it (its credit taken to cover Spain's tax)
    saleTax: o => (o.gain > 0 ? R.plusvalia * o.price + (!o.resident && !o.taxedWhereYouLive ? R.irnr * o.gain : 0) : 0),
    closingCosts: (price, _loan) => progressive(price, R.itp[region] ?? R.itp.other, o.fx) + price * R.notaryEtc,
    wealthTax(w) {
      const s = o.fx * g(w.f, w.year), e = (x: number) => x / s;
      const r = esWealthTax({
        region, financial: e(w.financial), pension: o.pensionInWealth === false ? 0 : e(w.pension),
        homes: w.homes.map(h => ({ value: e(h.value), cost: e(h.cost), main: h.main, debt: e(h.debt) })),
        capBase: e(w.income.base), capTax: e(w.income.tax),
      });
      return { wealth: r.wealth * s, solidarity: r.solidarity * s, full: r.full * s };
    },
  };
}
