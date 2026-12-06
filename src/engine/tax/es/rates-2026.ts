/**
 * Spanish personal tax constants (IRPF, territorio común), income year 2026, in euros.
 * Sources in docs/RATES.md. [UNVERIFIED] marks figures the research could not confirm in a primary source.
 */
export const ES_2026 = {
  baseYear: 2026,
  /**
   * General scale in two halves (art. 63 LIRPF and each region's own), taxed separately because each half
   * subtracts its own mínimo (Madrid's is higher). Catalonia: Decret-llei 5/2025 scale, in force from 2025.
   */
  stateScale: [[12450, 0.095], [20200, 0.12], [35200, 0.15], [60000, 0.185], [300000, 0.225], [Infinity, 0.245]],
  regional: {
    madrid: [[13362.22, 0.085], [19004.63, 0.107], [35425.68, 0.128], [57320.40, 0.174], [Infinity, 0.205]],
    catalonia: [[12500, 0.095], [22000, 0.125], [33000, 0.16], [53000, 0.19], [90000, 0.215], [120000, 0.235], [175000, 0.245], [Infinity, 0.255]],
    // escala supletoria: the regional half equals the state one
    other: [[12450, 0.095], [20200, 0.12], [35200, 0.15], [60000, 0.185], [300000, 0.225], [Infinity, 0.245]],
  },
  /** The regional half's mínimo personal: Madrid's own (DLeg 1/2010 art. 2); Catalonia and others: the state's. */
  regionalMinimo: {
    madrid: { base: 5956.65, over65: 1234.26, over75: 1502.58 },
    catalonia: { base: 5550, over65: 1150, over75: 1400 },
    other: { base: 5550, over65: 1150, over75: 1400 },
  },
  /** Savings scale (state + regional): interest, dividends and capital gains, home sales included. */
  savings: [[6000, 0.19], [50000, 0.21], [200000, 0.23], [300000, 0.27], [Infinity, 0.30]],
  /** State mínimo personal (art. 57 LIRPF): taxed at the scale's own rates and subtracted; more from 65, more again from 75. */
  minimo: { base: 5550, over65: 1150, over75: 1400 },
  /** Tributación conjunta of a married couple: off the general base, then the savings base (art. 84.2.3º LIRPF). */
  jointReduction: 3400,
  otrosGastos: 2000,        // flat deductible employment expense
  /** Reducción por rendimientos del trabajo (art. 20 LIRPF), on net work income RN; [UNVERIFIED for 2026] */
  red: { max: 7302, lo: 14852, mid: 17673.52, hi: 19747.50, slope1: 1.75, base2: 2364.34, slope2: 1.14, otherIncomeMax: 6500 },
  ssEmployee: 0.065,        // contingencias comunes 4.7% + desempleo 1.55% + FP 0.1% + MEI 0.15%
  ssMaxBase: 61214.40,      // 5,101.20 a month × 12
  /**
   * Employee share of the cotización de solidaridad above the maximum base (art. 19 bis LGSS, 2026): 0,19% up to
   * 10% above it, 0,21% from 10% to 50%, 0,24% beyond. The last two are the totals split like common contingencies.
   */
  ssSolidarity: [[0.10, 0.0019], [0.50, 0.0021], [Infinity, 0.0024]],
  /**
   * Employees' credit for low pay (DA 61ª LIRPF, 2026, RDL 5/2026): 590,89 € up to 17.094 € of gross work income,
   * less 20% of the excess; only with other income ≤ 6.500 €; at most the tax on work income.
   */
  smiCredit: { max: 590.89, from: 17094, taper: 0.2, otherIncomeMax: 6500 },
  /** Pension plan contributions reducing the base: 1,500 own; 10,000 with an employer plan. */
  planCap: 1500, planCapEmployer: 10000,
  /**
   * Impuesto sobre el Patrimonio (Ley 19/1991; on 31 December, worldwide, residents). Scales as [up to, rate].
   * Catalonia: Codi tributari llibre sisè arts. 621-1/2, with the 3,48% band above 20 M€ while the ITSGF lasts
   * (DL 10/2024). Madrid: the state scale with a 100% bonificación (DLeg 1/2010 art. 20).
   */
  wealth: {
    state: [[167129.45, 0.002], [334252.88, 0.003], [668499.75, 0.005], [1336999.51, 0.009], [2673999.01, 0.013], [5347998.03, 0.017], [10695996.06, 0.021], [Infinity, 0.035]],
    catalonia: [[167129.45, 0.0021], [334252.88, 0.00315], [668499.75, 0.00525], [1336999.51, 0.00945], [2673999.01, 0.01365], [5347998.03, 0.01785], [10695996.06, 0.02205], [20000000, 0.0275], [Infinity, 0.0348]],
    /** Mínimo exento by region; the bonificación (share of the tax forgiven). */
    minimo: { madrid: 700000, catalonia: 500000, other: 700000 },
    bonus: { madrid: 1, catalonia: 0, other: 0 },
    /** Main home (vivienda habitual) exempt up to this value (art. 4.Nueve.c). */
    mainHome: 300000,
    /** Límite conjunto (art. 31): income tax + wealth tax at most 60% of the income tax bases; the cut at most 80%. */
    capShare: 0.6, minPay: 0.2,
    /** Homes: the highest of valor catastral (about half the market value [UNVERIFIED ratio]) and acquisition cost. */
    cadastralOfMarket: 0.5,
  },
  /**
   * Impuesto Temporal de Solidaridad de las Grandes Fortunas (Ley 38/2022 art. 3; extended with no end date by
   * RDL 8/2023): base after a 700.000 € mínimo, 0% to 3 M€, then 1,7 / 2,1 / 3,5%; the wealth tax paid is deducted.
   */
  solidarity: { minimo: 700000, scale: [[3000000, 0], [5347998.03, 0.017], [10695996.06, 0.021], [Infinity, 0.035]] },
  /**
   * Pensión de jubilación (LGSS arts. 205–210 and DT 40ª after RDL 2/2023; Orden PJC cotización 2026): the
   * minimum base of the Régimen General (for gaps) [UNVERIFIED: 2026 from the SMI], the maximum base (rises with
   * prices + 1,2 pt a year to 2050), the maximum pension a month (prices + 0,115 pt a year to 2050), paid 14
   * times a year; age 67, or 65 with 38 years and 6 months.
   */
  pension: { minBase: 1424.40, maxBase: 5101.20, maxBaseExtra: 0.012, maxPension: 3359.60, maxPensionExtra: 0.00115, extraUntil: 2050, payments: 14, age: 67, earlyAge: 65, earlyMonths: 462 },
  /**
   * Valor catastral as a share of market value: set at 50% (RM 0,5, Orden EHA/1213/2005) but often far lower where the
   * valuation is old; 40% assumed [UNVERIFIED ratio]. Used for IBI and the imputed income on second homes.
   */
  catastralOfMarket: 0.4,
  /** IBI (TRLRHL art. 72): 0,4–1,1% of the valor catastral; Madrid 0,414%, Barcelona 0,66% (2026); 0,5% assumed. */
  ibi: 0.005,
  /**
   * ITP on a resale home (buyer), by region: Madrid 6%; Catalonia a marginal scale since 27.06.2025 (DL 5/2025:
   * 10% to 600.000 €, 11% to 900.000, 12% to 1,5 M, 13% above); other: 8% (Andalucía 7, Baleares 8, Valencia 9).
   */
  itp: { madrid: [[Infinity, 0.06]], catalonia: [[600000, 0.10], [900000, 0.11], [1500000, 0.12], [Infinity, 0.13]], other: [[Infinity, 0.08]] },
  /** Notary, land registry, gestoría and tasación (the lender pays the mortgage deed's tax and fees since Ley 5/2019). */
  notaryEtc: 0.01,
  /**
   * Plusvalía municipal (IIVTNU, TRLRHL arts. 104–110), paid by the seller when the land has gained: about 1% of the
   * price for a flat held about 10 years (land share of the valor catastral × the coefficient by years, up to 30%).
   */
  plusvalia: 0.01,
  /** IRNR on a non-resident's Spanish income (EU/EEA residents): imputed income on a home and a sale's gain. */
  irnr: 0.19,
  /**
   * Imputed income on second homes not let (art. 85 LIRPF): 1,1% of the valor catastral (revised values; 2% otherwise)
   * in the general base. From 2027 (RDL 29/2026) a marginal scale on all such homes' valor catastral together.
   */
  imputed: 0.011,
  imputed2027: [[100000, 0.011], [500000, 0.015], [1000000, 0.02], [Infinity, 0.03]],
  /**
   * Letting a home as the tenant's home (arts. 22–23 LIRPF): net income after expenses, interest included (interest and
   * repairs at most the rent), and 3% a year of the building's cost; a positive net is reduced by 50% (Ley 12/2023).
   */
  letReduction: 0.5, letAmortisation: 0.03,
} as const;
export type EsRegion = keyof typeof ES_2026.regional;
