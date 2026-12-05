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
  living: number; yearly: number; rent: number; retireSpend: number;
  // balances today
  cash: number; ask: number; depot: number; pension: number;
  // investing
  invest: number; investGrowth: number; bufferMonths: number; sweep: boolean; depotMode: DepotMode;
  // markets
  inflation: number; eqReturn: number; eqVol: number; penReturn: number; penVol: number; cashRate: number; swr: number;
  /** Correlation between monthly stock and pension return shocks (Monte Carlo only), −1 to 1. */
  retCorr: number;
  // tax settings
  kommune: number; kirke: number; thresholdIndex: number;
  flatIncome: number; flatGains: number;
  // housing
  buy: boolean; buyYear: number; price: number; downPct: number; mortgagePct: number;
  mortgageRate: number; bidrag: number; mortgageTerm: number; ioYears: number;
  bankRate: number; bankTerm: number; appreciation: number;
  ownerCosts: number; maintenance: number; utilities: number; landShare: number; grundPromille: number; otherClosing: number;
}

export interface IncomeTaxContext {
  salary: number;          // cash salary before AM-bidrag (own pension contribution already removed)
  pensionContrib: number;  // own + employer contributions (base for employment deduction)
  pensionPay: number;      // taxable pension payouts
  statePension: number;
  nki: number;             // net capital income (negative = net interest paid)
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
  propertyTax(value: number, landValue: number, grundPromille: number, f: number): { evs: number; grund: number };
  closingCosts(price: number, loan: number): number;
}

export interface YearRow {
  year: number; age: number; working: boolean; deflator: number;
  gross: number; salary: number; pensionContrib: number; penPay: number; statePen: number;
  incomeTax: number; am: number; shareTax: number; askTax: number; palTax: number; propTax: number;
  housing: number; interestPaid: number; principalPaid: number;
  living: number; invested: number; withdrawn: number; purchaseCash: number;
  cash: number; ask: number; depot: number; pension: number;
  home: number; mortgage: number; bankLoan: number; debt: number; equity: number; netWorth: number; liquid: number;
}

export interface RunResult { years: YearRow[]; ranOut: number | null; buyShortfall: number; inputs: Inputs }
