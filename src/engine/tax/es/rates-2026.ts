/**
 * Spanish personal tax constants (IRPF, territorio común), income year 2026, in euros.
 * Sources in docs/RATES.md. [UNVERIFIED] marks figures the research could not confirm in a primary source.
 */
export const ES_2026 = {
  baseYear: 2026,
  /** State + regional general scale combined (the regional mínimo equals the state one in all three). */
  general: {
    madrid: [[12450, 0.18], [13362.22, 0.205], [19004.63, 0.227], [20200, 0.248], [35200, 0.278], [35425.68, 0.313], [57320.40, 0.359], [60000, 0.39], [300000, 0.43], [Infinity, 0.45]],
    // Catalonia's middle brackets (12.5/16/19% at 22,000 and 33,000) are [UNVERIFIED]
    catalonia: [[12450, 0.19], [12500, 0.215], [20200, 0.245], [22000, 0.275], [33000, 0.31], [35200, 0.34], [53000, 0.375], [60000, 0.40], [90000, 0.44], [120000, 0.46], [175000, 0.47], [300000, 0.48], [Infinity, 0.50]],
    // escala supletoria: the regional scale equals the state one
    other: [[12450, 0.19], [20200, 0.24], [35200, 0.30], [60000, 0.37], [300000, 0.45], [Infinity, 0.47]],
  },
  /** Savings scale (state + regional): interest, dividends and capital gains, home sales included. */
  savings: [[6000, 0.19], [50000, 0.21], [200000, 0.23], [300000, 0.27], [Infinity, 0.30]],
  /** Mínimo personal (art. 57 LIRPF): taxed at the scale's own rates and subtracted; more from 65, more again from 75. */
  minimo: { base: 5550, over65: 1150, over75: 1400 },
  otrosGastos: 2000,        // flat deductible employment expense
  /** Reducción por rendimientos del trabajo (art. 20 LIRPF), on net work income RN; [UNVERIFIED for 2026] */
  red: { max: 7302, lo: 14852, mid: 17673.52, hi: 19747.50, slope1: 1.75, base2: 2364.34, slope2: 1.14, otherIncomeMax: 6500 },
  ssEmployee: 0.065,        // contingencias comunes 4.7% + desempleo 1.55% + FP 0.1% + MEI 0.15%
  ssMaxBase: 61214.40,      // 5,101.20 a month × 12
  ssSolidarity: 0.0021,     // employee share of the cuota de solidaridad above the maximum base (middle tier)
  /** Pension plan contributions reducing the base: 1,500 own; 10,000 with an employer plan. */
  planCap: 1500, planCapEmployer: 10000,
  /** IBI ≈ 0.6% of the valor catastral, which is about half of market value [UNVERIFIED ratio]. */
  ibiOfMarket: 0.003,
  /** ITP (transfer tax on resale homes, buyer) by region; other: middle of the 6–13% range. */
  itp: { madrid: 0.06, catalonia: 0.10, other: 0.08 },
  notaryEtc: 0.015,         // notary, registry, gestoría: rule of thumb [UNVERIFIED]
} as const;
export type EsRegion = keyof typeof ES_2026.general;
