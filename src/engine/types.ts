// All money amounts are DKK, nominal, unless a name says otherwise.

export type TaxSystemId = 'dk' | 'flat';
export type DepotMode = 'lager' | 'realisation';

export interface Inputs {
  taxSystem: TaxSystemId;
  eurDkk: number;
  // timeline
  startYear: number; startAge: number; retireAge: number; endAge: number;
  // income & pension
  salary: number; salaryGrowth: number;
  pensionOwn: number; pensionEmployer: number;
  payoutAge: number; payoutYears: number;
  statePension: number; statePensionAge: number; // monthly, today's money
  // spending (monthly unless stated)
  living: number; yearly: number; retireSpend: number;
  // balances today
  cash: number; ask: number; depot: number; pension: number;
  // investing
  invest: number; investGrowth: number; bufferMonths: number; sweep: boolean; depotMode: DepotMode;
  // markets
  inflation: number; eqReturn: number; eqVol: number; penReturn: number; penVol: number; cashRate: number; swr: number;
  /** Correlation between monthly stock and pension return shocks (Monte Carlo only), −1 to 1. */
  retCorr: number;
  /** Yearly volatility of home prices and their correlation with stocks (Monte Carlo only). */
  homeVol: number; homeCorr: number;
  // tax settings
  kommune: number; kirke: number; thresholdIndex: number;
  flatIncome: number; flatGains: number;
  // housing
  /** Rent + utilities per month (today's money), paid in years when you live in no home you own. */
  rent: number;
  /** Homes owned today or bought later, in any number, overlapping allowed. */
  homes: Home[];
}

/** home: you live there (stops rent). holiday: summer house for your own use. rental: let out all year. */
export type HomeUse = 'home' | 'holiday' | 'rental';

/**
 * One property. Amounts in today's money (the start year) unless stated; rates are decimals.
 * A home owned today starts with its current value and outstanding loans; a home bought later
 * is financed by a down payment, a realkredit (mortgage credit) loan and a bank loan for the rest.
 */
export interface Home {
  name: string;
  use: HomeUse;
  ownedNow: boolean;
  /** Bought later: purchase year. */
  buyYear: number;
  /** Owned now: current market value. Bought later: price in today's money, grown by `appreciation` to the purchase year. */
  price: number;
  /** Owned now: what you paid incl. buying costs (taxable gain basis for a rental). */
  basis: number;
  // financing when bought later (shares of the price)
  downPct: number; mortgagePct: number;
  // outstanding loans when owned now
  mortgageDebt: number; bankDebt: number;
  /** Realkredit loan: rate, bidragssats (lender margin), term in years (years left when owned now), interest-only years (left). */
  mortgageRate: number; bidrag: number; mortgageTerm: number; ioYears: number;
  /** Bank loan: rate and term in years (years left when owned now). */
  bankRate: number; bankTerm: number;
  /** Nominal home price growth per year. */
  appreciation: number;
  // running costs: monthly (today's money) except maintenance (share of value per year)
  ownerCosts: number; utilities: number; maintenance: number;
  /** Land share of the value, and the municipality's grundskyld (land tax) promille. */
  landShare: number; grundPromille: number;
  /** Buying costs besides tinglysning (lawyer, fees), today's money. */
  otherClosing: number;
  /** Selling: at 1 January of sellYear, paying sellCostPct of the value (estate agent, fees). */
  sell: boolean; sellYear: number; sellCostPct: number;
  /** Rental only: rent received per month, today's money. */
  rentIncome: number;
}

export interface IncomeTaxContext {
  salary: number;          // cash salary before AM-bidrag (own pension contribution already removed)
  pensionContrib: number;  // own + employer contributions (base for employment deduction)
  pensionPay: number;      // taxable pension payouts
  statePension: number;
  nki: number;             // net capital income (negative = net interest paid)
  rentalIncome?: number;   // surplus from letting property (personal income, pays AM-bidrag when positive)
  kommune: number; kirke: number;
  f: number;               // threshold indexation factor vs. the rates' base year
}

export interface IncomeTaxResult { total: number; am: number; kommune: number; state: number; pi: number }

export interface AskCapRule { cap: number; basis: 'value' | 'deposits' }

/** A country's tax rules. Add a new country by implementing this and registering it in tax/index.ts. */
export interface TaxSystem {
  id: TaxSystemId;
  name: string;
  baseYear: number;
  incomeTax(c: IncomeTaxContext): IncomeTaxResult;
  /** Tax on a year's gains in a normal investment account (lager) or realised gains (realisation). */
  shareIncomeTax(gain: number, f: number): number;
  /** Tax-advantaged equity wrapper (ASK in Denmark). */
  wrapperTax(gain: number): number;
  wrapperCap(year: number, f: number): AskCapRule;
  pensionReturnTax(gain: number): number;
  /** Share of a pension contribution that lands in the pension account. */
  pensionDepositFactor(): number;
  /** Yearly property taxes. A home let out all year pays no ejendomsværdiskat (evs). */
  propertyTax(value: number, landValue: number, grundPromille: number, f: number, use?: HomeUse): { evs: number; grund: number };
  /** Whether a sale gain is taxed (as capital income), by use. */
  saleGainTaxable(use: HomeUse): boolean;
  closingCosts(price: number, loan: number): number;
}

/** One home's year. Flows are yearly; balances are at year end. */
export interface HomeYear {
  owned: boolean; value: number; mortgage: number; bankLoan: number;
  interest: number; bidrag: number; principal: number;
  evs: number; grund: number; running: number; rentIncome: number;
  purchaseCash: number; purchasePrice: number; saleNet: number;
  /** Bought or sold on 1 January of this year. */
  bought: boolean; sold: boolean;
}

export interface YearRow {
  year: number; age: number; working: boolean; deflator: number;
  gross: number; salary: number; pensionContrib: number; penPay: number; statePen: number;
  incomeTax: number; am: number; shareTax: number; askTax: number; palTax: number; propTax: number;
  /** Rent + all owned homes' running costs, property taxes, interest, bidrag and repayments. */
  housing: number; interestPaid: number; principalPaid: number; rentPaid: number;
  /** Rent received from let homes. */
  rentalIncome: number;
  living: number; invested: number; withdrawn: number; purchaseCash: number;
  /** Cash from selling homes after selling costs and repaying their loans. */
  saleNet: number;
  cash: number; ask: number; depot: number; pension: number;
  home: number; mortgage: number; bankLoan: number; debt: number; equity: number; netWorth: number; liquid: number;
  homes: HomeYear[];
}

export interface RunResult {
  years: YearRow[]; ranOut: number | null;
  /** Largest cash shortfall at the end of a purchase year, and that year (null if none). */
  buyShortfall: number; buyShortfallYear: number | null;
  inputs: Inputs;
}
