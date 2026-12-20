// All money amounts are DKK, nominal, unless a name says otherwise.

export type TaxSystemId = 'dk' | 'es' | 'us' | 'ch' | 'flat';
export type DepotMode = 'lager' | 'realisation';

export interface Inputs {
  taxSystem: TaxSystemId;
  eurDkk: number;
  // timeline
  /** The day the plan starts and the balances below are valid: today, in the app. ISO 'YYYY-MM-DD'. */
  startDate: string;
  /** Date of birth, ISO. Ages are birthdays: you retire, draw pensions and end the plan by them. */
  birthDate: string;
  retireAge: number; endAge: number;
  /** Net worth goal, DKK (in today's money when shown in today's money); 0: 1 M€. `goalAge`: the age to reach it by, 0: none. */
  goal: number; goalAge: number;
  // income & pension: the job you have today
  salary: number; salaryGrowth: number;
  pensionOwn: number; pensionEmployer: number;
  /** Later changes to work: breaks (no salary) and job changes, in any order. See career.ts. */
  career: CareerStep[];
  payoutAge: number; payoutYears: number;
  /**
   * Denmark: how the pension (other than aldersopsparing) is paid out. 'rate': ratepension over
   * `payoutYears`; contributions above the yearly ratepension cap go to a livrente. 'life': all of it is
   * a livrente, paid until the plan's end age. Both are taxed as personal income when paid out.
   */
  pensionPayout: 'rate' | 'life';
  /** Denmark: yearly amount (today's money) of your own contribution paid into aldersopsparing: no deduction, tax-free payout; capped by law. */
  alderYearly: number;
  /** The part of today's pension balance held in aldersopsparing. */
  alderNow: number;
  /**
   * Denmark: the kind of pension scheme. 'ordinary': contributions deductible, returns pay PAL-skat, payouts
   * taxed. '53a': a scheme under pensionsbeskatningsloven § 53 A without deduction (often chosen by people
   * who expect to move abroad): contributions are taxed as salary, the yearly return is capital income while
   * you live in Denmark (no PAL-skat), payouts are tax-free. Applies to your own pension, not a partner's.
   */
  pensionScheme: 'ordinary' | '53a';
  /** With '53a': the part of today's pension balance still in an ordinary scheme (from before). */
  ordinaryNow: number;
  statePension: number; statePensionAge: number; // monthly, today's money
  // spending (monthly unless stated)
  living: number; yearly: number; retireSpend: number;
  /**
   * How retirement spending follows the markets. 'fixed': spend the plan and sell what is needed.
   * 'guardrails' (plan-relative): at each 1 January in retirement, when the ASK and investment account are
   * more than 20% below what the plan expects on the median path, retirement living costs are cut by
   * 10%, not below `spendFloor` of the plan; once they are back within 10%, spending goes up by 10% a
   * year, up to the plan. On the median path itself nothing changes.
   */
  spendRule: 'fixed' | 'guardrails';
  /** The lowest share of planned retirement living costs the guardrails cut to. */
  spendFloor: number;
  /**
   * A partner in the household: their own salary, pension and income tax, in the country you live in.
   * Homes, savings and investments are shared (held half each); each of you has your own living costs. Their job
   * runs from today to their retirement; it is the household's from the day you live together.
   */
  partner: boolean;
  /** The day you live together (a day before today: already together). */
  partnerFrom: string;
  /** The partner's own living costs per month and yearly costs (today's money), from living together. */
  partnerLiving: number; partnerYearly: number;
  /** Rent + utilities per month (today's money) while living together in no home you own, when you move in later than today. */
  rentTogether: number;
  /** Savings (cash) the partner brings when you move in together; added to today's cash if you already live together. */
  partnerSavings: number;
  partnerBirth: string; partnerSalary: number; partnerGrowth: number;
  partnerPensionOwn: number; partnerPensionEmployer: number; partnerRetireAge: number;
  /** Their pension savings today, and their state pension per month (today's money) from the state pension age. */
  partnerPension: number; partnerStatePension: number;
  /** The partner's breaks and job changes (no moves: the household lives where you do). */
  partnerCareer: CareerStep[];
  /** Married (Denmark): the aktieindkomst threshold is shared (doubled) and each of you can have an ASK. */
  married: boolean;
  /** Children's dates of birth (ISO; a future date is a planned child). Their costs run from birth to 18. */
  children: string[];
  /** Extra costs per child per month, today's money, from birth to 18 (not scaled down in retirement). */
  childCost: number;
  /** Denmark: the børne- og ungeydelse (child benefit) you receive: all of it, half (shared with the other parent), or none. */
  childBenefit: 'full' | 'half' | 'none';
  // balances today
  cash: number; ask: number; depot: number; pension: number;
  // investing
  invest: number;
  /** Denmark: each 1 January (and today), move the investment account into the ASK while it has room. */
  fillAsk: boolean; investGrowth: number; bufferMonths: number; sweep: boolean;
  /**
   * Where the investment account's gains can be taxed either way (Denmark): the share taxed each year on its gains
   * (lagerbeskatning: ETFs, accumulating funds); the rest is taxed when sold (realisation: shares, distributing funds).
   */
  depotLager: number;
  /**
   * Denmark, moving abroad: defer the exit tax on shares (henstand, form 04.065: interest-free, repaid as the
   * shares you left with are sold). false: paid when you leave. Missing in older saves: true.
   */
  exitDefer: boolean;
  // markets
  inflation: number; eqReturn: number; eqVol: number; penReturn: number; penVol: number; cashRate: number; swr: number;
  /** Correlation between monthly stock and pension return shocks (Monte Carlo only), −1 to 1. */
  retCorr: number;
  /** Yearly volatility of home prices and their correlation with stocks (Monte Carlo only). */
  homeVol: number; homeCorr: number;
  /** Spread (standard deviation) of a variable mortgage rate at each reset (Monte Carlo only). */
  rateVol: number;
  // tax settings
  kommune: number; kirke: number; thresholdIndex: number;
  /** The other country's plain rates. */
  flatIncome: number; flatGains: number; flatProperty: number; flatBuyCost: number;
  /** Other countries: exchange rates (DKK per unit), Spain's region, a US state's income and property tax, Zürich's Steuerfuss. */
  usdDkk: number; chfDkk: number; esRegion: 'madrid' | 'catalonia' | 'other';
  usStateTax: number; usPropertyTax: number; chMultiplier: number;
  /**
   * Spain: whether a Danish (foreign) pension counts in the wealth tax (the DGT has held foreign schemes are not
   * exempt), and whether Danish tax-free payouts (aldersopsparing, § 53 A) are taxed whole as work income or
   * only on their growth as savings income (no ruling: whole is the cautious reading).
   */
  esPensionWealth: boolean; esFreePayout: 'all' | 'gain';
  /** Living outside Denmark: PAL-skat exemption applied for (form 07.058), so a Danish pension's return is untaxed. */
  palExemptAbroad: boolean;
  /** Yearly rise of Spain's income and wealth tax thresholds (Spain does not index them by law; default 0). */
  esIndex: number;
  /** How a § 53 A pension pays out: over the payout period, all at once the day before first moving away from
   * Denmark, or all at once on `take53Date`. Taken out, it is invested in the investment account. */
  take53: 'payout' | 'move' | 'date';
  /** Pension contributions while working abroad: paid as salary (no plan there), into a company plan there (`local`),
   * or into today's country's scheme (still employed from home). */
  abroadPension: 'salary' | 'local' | 'home';
  take53Date: string;
  /** Years lived outside Denmark between your 15th birthday and today (folkepension is earned by years in Denmark). */
  yearsAbroad: number;
  // housing
  /** Rent + utilities per month (today's money), paid on the days you live in no home you own. */
  rent: number;
  /** Homes owned today or bought later, in any number, overlapping allowed. */
  homes: Home[];
  /**
   * Things you own besides homes and accounts (a car, furniture, a watch, art): each worth `value` today, following
   * its own rule. They count in net worth only: never sold or spent, no tax, no market shocks.
   */
  things: Thing[];
}

/**
 * How a thing's value changes from today's, in nominal DKK (t: years since the start date on the month scale).
 * fixed: keeps today's value. declining: loses `perYear` of its value a year, never below `floor`. straight: falls
 * evenly from today's value to `residual` on `until`, then stays. growing: gains `perYear` a year.
 */
export type ThingRule = 'fixed' | 'declining' | 'straight' | 'growing';

/** Something you own and keep (Kontoro's "Things you own"). Amounts DKK, rates decimals. */
export interface Thing {
  /** Stable id within the list (made by the app, or Kontoro's account id when imported). */
  id?: string;
  name: string;
  /** Its value today. */
  value: number;
  rule: ThingRule;
  /** declining: the share lost a year; growing: the share gained a year. */
  perYear: number;
  /** declining: never below this. */
  floor: number;
  /** straight: the day it reaches `residual`, ISO. */
  until: string;
  /** straight: the value it ends at. */
  residual: number;
}

/**
 * A change to work on a date, before retirement.
 * - break: no salary from `from` until `to` (sabbatical, leave, studies). Living costs go on; monthly
 *   investing pauses. Afterwards work resumes on the same terms; `after` says what happens to the
 *   salary: 'continue' = as if you had kept working (raises carry on through the break),
 *   'last' = the salary you had when the break started (no raises during it).
 * - move: from `from` you live (and pay tax) in `country`. Salary and work go on unchanged.
 * - job: from `from`, a new salary path. `salaryFrom` 'continue' = the salary you would have had that
 *   day on the previous path (also after a break); 'set' = `salary`, a yearly amount in today's money.
 *   Then `growth` per year, and the job's own pension rates.
 */
export interface CareerStep {
  /** Stable id within the list, for scenarios (the app's own; the engine ignores it). */
  id?: string;
  kind: 'break' | 'job' | 'move';
  name: string;
  from: string; to: string;
  after: 'continue' | 'last';
  salaryFrom: 'continue' | 'set';
  salary: number; growth: number; pensionOwn: number; pensionEmployer: number;
  /** move: the country you live in from `from`. job: '' = where you live then, or a country you move to for it. */
  country: '' | TaxSystemId;
}

/** home: you live there (stops rent). holiday: summer house for your own use. rental: let out all year. */
export type HomeUse = 'home' | 'holiday' | 'rental';

/**
 * One property. Amounts in today's money (the start year) unless stated; rates are decimals.
 * A home owned today starts with its current value and outstanding loans; a home bought later
 * is financed by a down payment, a realkredit (mortgage credit) loan and a bank loan for the rest.
 */
export interface Home {
  /** Stable id within the list, for scenarios (the app's own; the engine ignores it). */
  id?: string;
  name: string;
  /** Where the home is: its property taxes, buying costs and loans follow that country's rules. */
  country: TaxSystemId;
  use: HomeUse;
  ownedNow: boolean;
  /** Bought later: date you take over the home (overtagelsesdag), ISO. */
  buyDate: string;
  /** Owned now: current market value. Bought later: price in today's money, grown by `appreciation` to the purchase date. */
  price: number;
  /** Owned now: what you paid incl. buying costs (taxable gain basis for a rental). */
  basis: number;
  // financing when bought later (shares of the price)
  downPct: number; mortgagePct: number;
  // outstanding loans when owned now
  mortgageDebt: number; bankDebt: number;
  /** Realkredit loan: rate, bidragssats (lender margin), term in years (years left when owned now), interest-only years (left). */
  mortgageRate: number; bidrag: number; mortgageTerm: number; ioYears: number;
  /**
   * fixed: the rate holds for the whole term. variable: it resets every `resetYears` (F1, F3, F5) from
   * the loan's start (today for a home owned now) to `rateLater`; in Monte Carlo the reset rate is
   * drawn around `rateLater` with the spread `rateVol` (Markets).
   */
  rateType: 'fixed' | 'variable'; resetYears: number; rateLater: number;
  /** Refinancing (omlægning): on `refiDate` the realkredit loan moves to a fixed `refiRate` for the rest of its term, costing `refiCost` (today's money). */
  refi: boolean; refiDate: string; refiRate: number; refiCost: number;
  /** Bank loan: rate and term in years (years left when owned now). */
  bankRate: number; bankTerm: number;
  /** Nominal home price growth per year. */
  appreciation: number;
  // running costs: monthly (today's money) except maintenance (share of value per year)
  ownerCosts: number; utilities: number; maintenance: number;
  /** Land share of the value, and the municipality's grundskyld (land tax) promille. */
  landShare: number; grundPromille: number;
  /**
   * Denmark: the first year's ejendomsværdiskat and grundskyld as a sales prospectus gives them (DKK a year,
   * today's prices), from the public valuations; 0 works them out from the price. They then follow the value.
   */
  evsYear: number; grundYear: number;
  /** Buying costs besides tinglysning (lawyer, fees), today's money. */
  otherClosing: number;
  /** Selling: on sellDate (ISO), paying sellCostPct of the value (estate agent, fees). */
  sell: boolean; sellDate: string; sellCostPct: number;
  /** Rental only: rent received per month, today's money. */
  rentIncome: number;
}

export interface IncomeTaxContext {
  salary: number;          // cash salary before AM-bidrag (own pension contribution already removed)
  pensionContrib: number;  // own + employer contributions (base for employment deduction)
  pensionPay: number;      // taxable pension payouts
  statePension: number;
  nki: number;             // net capital income (negative = net interest paid)
  /** One-off taxable capital gain (a home sale), already the taxable amount. Denmark: capital income. */
  capGain?: number;
  /** Own pension contribution, part of pensionContrib (already removed from salary). */
  pensionOwn?: number;
  /**
   * Denmark: own contribution to aldersopsparing, part of pensionContrib. AM-bidrag is withheld from it at deposit;
   * the rest is not deductible, so it stays personal income.
   */
  pensionTaxed?: number;
  /** Calendar year, for rules that change on a date. */
  year?: number;
  rentalIncome?: number;   // surplus from letting property (personal income, pays AM-bidrag when positive)
  /** Age on 31 December of the year (Spain: the mínimo grows from 65 and 75). */
  age?: number;
  /** Interest received, before any interest paid (Spain: mortgage interest is not deductible). */
  interest?: number;
  /** Spain, an option: the growth part of Danish tax-free pension payouts, taxed as savings income. */
  pensionGain?: number;
  /** Tax another country (Denmark) charged on `income` that is also in this country's general base: credited. */
  foreignTax?: { tax: number; income: number };
  /**
   * Married, with the partner's capital income counted in `nki` (Denmark: spouses pool their net capital income,
   * so the extra relief on negative capital income covers 100,000 kr in place of 50,000, PSL § 11, stk. 2).
   */
  spouses?: boolean;
  /** Homes in the year, for rules that tax owning one (imputed rent) or let one (Spain's rental deductions). */
  homes?: HomeIncome;
  kommune: number; kirke: number;
  f: number;               // threshold indexation factor vs. the rates' base year
}

/**
 * Homes over a year, each amount the year's average (market value × the part of the year owned) or its total.
 * "Here": in the country whose tax this is; "abroad": elsewhere.
 */
export interface HomeIncome {
  /** Homes you live in (use "home"). */
  ownHere: number; ownAbroad: number;
  /** Second homes not let (use "holiday"). */
  holidayHere: number; holidayAbroad: number;
  /** Let homes: the year's loan interest, and the building's part of what they cost (price and buying costs less the land). */
  letInterest: number; letBuilding: number;
}

/** A home sold: what the rules on its gain need besides the gain itself. */
export interface SaleContext {
  /** Your age on the day of the sale. */
  age: number;
  /**
   * The share of the sale proceeds (after selling costs) that a new home you live in, bought within two years
   * before or after the sale, takes up (0–1): anywhere, and in the sold home's country.
   */
  reinvest: number; reinvestHere: number;
  /** Owned when the plan starts (bought before today, so held for longer than the plan shows). */
  ownedToday: boolean;
  /** Owners: 2 for a couple (each owns half; the United States' exclusion is per owner). */
  owners?: number;
}

export interface IncomeTaxResult {
  total: number; am: number; kommune: number; state: number; pi: number;
  /** Spain: the base and tax that its wealth tax's income cap counts (gains on assets held over a year left out). */
  capBase?: number; capTax?: number;
  /** Spain: the savings income already taxed, and the personal allowance (mínimo) the general base left unused. */
  savings?: SavingsRoom;
  /** Denmark: the personfradrag left unused against kommuneskat and against the state taxes (kr), for a spouse to use. */
  pfUnused?: { kommune: number; state: number };
}

/** Savings income already taxed in the year, and an allowance still free to set against more of it. */
export interface SavingsRoom { savings: number; allowance: number; /** Spain: the regional half's own unused mínimo. */ allowance2?: number }

/** value: cap on the account's value; deposits: on total deposits; yearly: on each year's deposits. */
export interface AskCapRule { cap: number; basis: 'value' | 'deposits' | 'yearly' }

/** A country's tax rules. Add a new country by implementing this and registering it in tax/index.ts. */
export interface TaxSystem {
  id: TaxSystemId;
  name: string;
  baseYear: number;
  incomeTax(c: IncomeTaxContext): IncomeTaxResult;
  /**
   * A married couple's income tax where the rules for spouses differ from taxing each alone (Denmark: the unused
   * personfradrag passes to the other; Switzerland and the United States: one joint return). `optional`: the couple
   * may choose each year (Spain's tributación conjunta), and the lower of the two is taken. `a` and `b` each hold
   * their own income and their half of what the household owns together.
   */
  couple?: { optional: boolean; tax(a: IncomeTaxContext, b: IncomeTaxContext): IncomeTaxResult };
  /** Its wealth tax taxes a married couple on their wealth together, on its own tariff (Switzerland). */
  wealthJoint?: boolean;
  /**
   * Tax on a year's gains in a normal investment account (lager) or realised gains (realisation). `other`: the
   * year's other savings income and unused allowance (Spain: the gains are taxed on top of that income, on one scale).
   */
  shareIncomeTax(gain: number, f: number, other?: SavingsRoom, year?: number): number;
  /**
   * The country's tax-advantaged equity account (ASK in Denmark), or null if none. It is a national
   * product: when you move away it is closed and its value moves to the investment account.
   */
  wrapper: string | null;
  /** How the investment account is taxed: yearly on gains (lager), when sold, or the user's choice. */
  freeAccountMode: 'choice' | 'lager' | 'realisation';
  /** Tax on the wrapper's net gains of a year. */
  wrapperTax(gain: number): number;
  wrapperCap(year: number, f: number): AskCapRule;
  pensionReturnTax(gain: number): number;
  /** Share of a pension contribution that lands in the pension account. */
  pensionDepositFactor(): number;
  /** Yearly property taxes. A home let out all year pays no ejendomsværdiskat (evs). */
  propertyTax(value: number, landValue: number, grundPromille: number, f: number, use?: HomeUse, year?: number, resident?: boolean): { evs: number; grund: number };
  /** The taxable part of the gain on selling a home, by use (0 when exempt), after `years` owned: income tax where you live. */
  taxableSaleGain(use: HomeUse, gain: number, years?: number, sale?: SaleContext): number;
  /**
   * A tax the home's own country charges on a sale whoever sells, paid on the day (Switzerland: Grundstückgewinnsteuer;
   * Spain: plusvalía municipal, and its tax on a non-resident's gain). `resident`: you live in that country;
   * `taxedWhereYouLive`: your own country taxes the gain (its credit is taken to cover a foreign tax on it).
   */
  saleTax?(o: { price: number; gain: number; years: number; use: HomeUse; f: number; resident: boolean; taxedWhereYouLive: boolean; sale: SaleContext }): number;
  closingCosts(price: number, loan: number): number;
  /**
   * Its income tax counts homes you use yourself (`IncomeTaxContext.homes`): an imputed rent or income (Spain's
   * second homes, Switzerland's Eigenmietwert). The simulation then works out that tax per home.
   */
  imputesHomes?: boolean;
  /** A yearly tax on net wealth at 31 December where you live (Spain, Switzerland), or none. */
  wealthTax?(w: WealthContext): WealthTaxResult;
}

/** What a wealth tax is levied on, at 31 December, in DKK. */
export interface WealthContext {
  year: number; f: number;
  /** Cash and investments (wrapper and investment account). */
  financial: number;
  /** Pension savings (their value). */
  pension: number;
  /** Homes: market value, acquisition cost, whether it is your main home, its loans, and whether it is in that country. */
  homes: { value: number; cost: number; main: boolean; debt: number; here?: boolean }[];
  /** The year's income tax there, for a cap tied to income (Spain's límite conjunto): its base and its tax. */
  income: { base: number; tax: number };
  /** A married couple's wealth together (only for a system with `wealthJoint`). */
  married?: boolean;
}

export interface WealthTaxResult {
  /** The wealth tax proper (Spain: Impuesto sobre el Patrimonio) and a national surtax on large fortunes. */
  wealth: number; solidarity: number;
  /** Both before any cap by income (Spain's límite conjunto); the same as their sum when no cap applies. */
  full?: number;
}

/** One home's year. Flows are yearly; balances are at year end. */
export interface HomeYear {
  owned: boolean; value: number; mortgage: number; bankLoan: number;
  /** Months of the year it was owned. */
  months: number;
  interest: number; bidrag: number; principal: number;
  evs: number; grund: number; running: number; rentIncome: number;
  purchaseCash: number; purchasePrice: number; saleNet: number;
  /** A sale this year: the price, the selling costs (estate agent, fees) and the gain taxed as income (0 when tax-free). */
  salePrice: number; saleCost: number; taxableGain: number;
  /** Refinancing costs paid this year. */
  refi: number;
  /** A tax the home's country charged on its sale this year (see `TaxSystem.saleTax`). */
  saleTax: number;
  /** The income tax the interest and bidrag on this home saved this year (Denmark: rentefradrag; 0 where not deductible). */
  interestRelief: number;
  /** The income tax on this home's imputed rent or income this year (Switzerland's Eigenmietwert; Spain's second homes). */
  imputedTax: number;
  /** Cash and investments just before the purchase, after any sale the same day. */
  liquidBefore: number;
  /** Bought or sold during this year. */
  bought: boolean; sold: boolean;
}

/**
 * One calendar year of the plan (the first one starts on the start date). Flows are totals for the
 * days covered; balances are at the end of the year.
 */
export interface YearRow {
  /** Age reached during the year; working: still working on 1 January (or on the start date). */
  year: number; age: number; working: boolean;
  /** Country of residence at the end of the year (its rules tax the year's investments). */
  country: TaxSystemId;
  /** Months of the year inside the plan: 12, or less in the first year. */
  months: number;
  /** Price level of the year's flows (prices and salary move each 1 January), today = 1. */
  priceIndex: number;
  /** Price level at the end of the year, for its balances, today = 1. */
  deflator: number;
  gross: number; salary: number; pensionContrib: number; penPay: number; statePen: number;
  /** Of statePen: Spain's contributory pension (the rest is the state pension entered, e.g. folkepension, and the partner's). */
  statePenEs: number;
  /** Of penPay: the tax-free part (aldersopsparing). */
  penPayFree: number;
  /** Balance at 31 December of the pension earned working abroad (part of `pension`). */
  pensionAbroad: number;
  /** Balance at 31 December of the pension held under § 53 A (part of `pension`). */
  pension53: number;
  /** Its return this year taxed as Danish capital income, after losses carried forward (0 while abroad). */
  pension53Return: number;
  /**
   * Of shareTax: exit tax paid this year on share gains when moving abroad (Denmark: 100.000 kr or more in
   * shares): all of it when you leave, or with the deferral, the repayments as the shares are sold.
   */
  exitTax: number;
  /** Exit tax deferred and still owed at the end of the year (henstandssaldo; not counted in net worth). */
  exitDeferred: number;
  /** Retirement living costs as a share of the plan this year (1 unless the guardrails cut them). */
  spendLevel: number;
  /** Of salary, gross, pensionContrib, penPay, statePen and incomeTax: the partner's part. */
  partnerSalary: number; partnerTax: number;
  /** Of living: the partner's own costs. */
  partnerLiving: number;
  /** Children's costs (part of living) and the tax-free child benefit received. */
  childCost: number; childBenefit: number;
  incomeTax: number; am: number; shareTax: number; askTax: number; palTax: number; propTax: number;
  /** Wealth tax where you live on 31 December (Spain: Impuesto sobre el Patrimonio and the solidarity tax), paid from cash. */
  wealthTax: number;
  /** The wealth tax before Spain's límite conjunto cut it (income tax + wealth tax at most 60% of the year's taxable
   * income); the same as wealthTax when the cap did not apply. */
  wealthTaxFull?: number;
  /** Of incomeTax: Denmark's tax on Danish pensions while you live in Spain (no treaty; Spain credits it). */
  dkSourceTax: number;
  /** Rent + all owned homes' running costs, property taxes, interest, bidrag and repayments. */
  housing: number; interestPaid: number; principalPaid: number;
  /** The income tax the year's loan interest saved (its share of each home is `homes[i].interestRelief`). */
  interestRelief: number; rentPaid: number;
  /** Rent received from let homes. */
  rentalIncome: number;
  living: number; invested: number; withdrawn: number; purchaseCash: number;
  /** Cash from selling homes after selling costs and repaying their loans. */
  saleNet: number;
  cash: number; ask: number; depot: number; pension: number;
  home: number; mortgage: number; bankLoan: number; debt: number; equity: number;
  /** Things you own (`Inputs.things`) at their value on 31 December; part of net worth, never of liquid money. */
  things: number;
  netWorth: number; liquid: number;
  homes: HomeYear[];
}

/** Balances at one date (the start, then each month end), for charts. */
export interface Point {
  date: string;
  /** Age in years, with the fraction since the last birthday. */
  age: number;
  deflator: number;
  cash: number; ask: number; depot: number; pension: number; home: number; debt: number;
  /** Things you own, at their value that day. */
  things: number;
  netWorth: number;
}

export interface PlanEvent {
  date: string; age: number;
  kind: 'buy' | 'sell' | 'retire' | 'break' | 'job' | 'move' | 'refi' | 'payout' | 'take53' | 'state' | 'esPension' | 'child' | 'partner' | 'together' | 'pbreak' | 'pjob';
  name: string;
  /**
   * What happened that day, DKK nominal. buy: price, cashOut (deposit and costs), loans. sell: net (after
   * costs and loans), gain (taxable). move: askTax (closing the tax-advantaged account), exitTax (on
   * unrealised share gains), deferred (of exitTax, not paid now: henstand), shares (their value when leaving), gain (untaxed), limit (Denmark's share limit, 0 elsewhere). refi: cost.
   */
  amounts?: Record<string, number>;
  /** move: the country you leave. */
  from?: string;
}

export interface RunResult {
  years: YearRow[];
  /** Age (completed years) when cash and investments first run out, or null. */
  ranOut: number | null;
  /** Age when cash and investments first run out on or after the retirement day, or null. */
  ranOutRetired: number | null;
  /** A cash gap before retirement (overdraft with no investments left): first age, deepest overdraft (DKK nominal), months short. */
  gap: { age: number; worst: number; months: number } | null;
  /** Month-end balances from the start date; only with `{ points: true }`. */
  points: Point[];
  events: PlanEvent[];
  /** Largest cash shortfall at the end of a purchase year, and that year (null if none). */
  buyShortfall: number; buyShortfallYear: number | null;
  inputs: Inputs;
}
