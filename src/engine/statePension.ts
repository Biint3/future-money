// Public pensions that depend on where you lived and worked (docs/RATES.md, "State pensions"):
// - Denmark's folkepension is earned by years of residence between 15 and pension age.
// - Spain's contributory pension (pensión de jubilación) comes from Spanish contribution bases, with years
//   insured in another EU country counted for the percentage and then paid pro rata (Reg. 883/2004 art. 52).
// Pure: months are integers (year × 12 + month − 1), amounts in the plan's currency (DKK), nominal.

/** Share of a full folkepension (pensionsloven § 5 as from 2018): months lived in Denmark between 15 and pension
 * age over 9/10 of those months, at most 1, in whole percent. Under a year lived there: nothing. Reaching pension age
 * before 1 July 2025 (already a pensioner, or the old 40-year rule): the amount entered is taken as it is. */
export function folkepensionShare(dkMonths: number, periodMonths: number, pensionDayIso: string): number {
  if (pensionDayIso < '2025-07-01') return 1;
  if (dkMonths < 12 || periodMonths <= 0) return 0;
  return Math.min(1, Math.round(100 * dkMonths / (0.9 * periodMonths)) / 100);
}

/** Spain's percentage by months insured (art. 210 LGSS, from 2027): 50% at 15 years, +0,19% a month for 248
 * months, then +0,18% for 16: 100% at 37 years. Under 15 years: 0. */
export function esPercentage(months: number): number {
  if (months < 180) return 0;
  const m = months - 180;
  return Math.min(1, 0.5 + 0.0019 * Math.min(m, 248) + 0.0018 * Math.min(Math.max(0, m - 248), 16));
}

export interface EsPensionInput {
  /** Month of the claim (the pension starts at its first day). */
  claim: number;
  /** Spanish monthly contribution bases actually paid (already within the minimum and maximum bases; a month
   * worked in part carries that part of its base). */
  bases: Map<number, number>;
  /** Months contributed in Spain. */
  esMonths: number;
  /** Whether a month was insured in another EU country (Denmark: lived there), for the window. */
  abroad: (month: number) => boolean;
  /** Months insured in other EU countries before the claim, which count for the 15 years, the percentage and the pro rata. */
  abroadMonths: number;
  /** The price level of a month (1 = the plan's start), for uprating old bases. */
  price: (month: number) => number;
  /** The minimum contribution base of a month (for gaps). */
  minBase: (month: number) => number;
  /** The maximum pension, a month (14 a year), in the claim's year. */
  maxPension: number;
}

/**
 * Spain's monthly pension (paid 14 times a year) at the claim, or 0 without the 15 years (Spanish and EU months
 * together) or with under a year in Spain (Reg. 883/2004 art. 57).
 *
 * Base reguladora (art. 209 and DT 40ª LGSS after RDL 2/2023): from the window of M = 300 + 4k months before the
 * claim, the best K = 300 + 2k bases over K × 14/12 (k = year − 2025, at most 12), or until 2040 the last 300 over
 * 350 if higher. Bases older than 24 months are uprated by prices. Months insured abroad take the Spanish base
 * nearest in time, at its real value (Annex XI Spain, point 2; C-2/17 Crespo Rey). Other gaps: the first 48 at
 * the minimum base, the rest at half of it (art. 209.1.b). Theoretical amount = BR × the percentage of all months,
 * at most the maximum pension; Spain pays it pro rata to its months, or its own pension on Spanish months alone
 * if that is higher.
 */
export function esPensionMonthly(o: EsPensionInput, claimYear: number): number {
  return esPensionDetail(o, claimYear).monthly;
}

/** The same, with how it was reached: `own` when Spain's pension on its own months is higher than the pro rata
 * one (other EU years then change nothing), the base reguladora and the percentage. */
export function esPensionDetail(o: EsPensionInput, claimYear: number): { monthly: number; own: boolean; capped: boolean; br: number; pct: number } {
  const none = { monthly: 0, own: false, capped: false, br: 0, pct: 0 };
  const esMonths = o.esMonths;
  if (esMonths < 12 || o.bases.size === 0) return none;
  const total = esMonths + o.abroadMonths;
  if (total < 180) return none;
  const k = Math.min(12, Math.max(0, claimYear - 2025));
  const M = 300 + 4 * k, K = 300 + 2 * k, D = K * 14 / 12;
  const esKeys = [...o.bases.keys()].sort((a, b) => a - b);
  const nearest = (m: number) => {
    let best = esKeys[0];
    for (const x of esKeys) if (Math.abs(x - m) < Math.abs(best - m)) best = x;
    return best;
  };
  const upTo = o.claim - 25; // bases before the last 24 months are uprated to this month's prices
  let gaps = 0;
  const window: number[] = [];
  for (let m = o.claim - M; m < o.claim; m++) {
    let b: number;
    if (o.bases.has(m)) b = o.bases.get(m)!;
    else if (o.abroad(m)) { const n = nearest(m); b = o.bases.get(n)! * o.price(m) / o.price(n); }
    else { gaps++; b = o.minBase(m) * (gaps <= 48 ? 1 : 0.5); }
    window.push(m < upTo ? b * o.price(upTo) / o.price(m) : b);
  }
  const best = [...window].sort((a, b) => b - a).slice(0, K).reduce((s, x) => s + x, 0) / D;
  const last300 = window.slice(-300).reduce((s, x) => s + x, 0) / 350;
  const br = claimYear <= 2040 ? Math.max(best, last300) : best;
  const theoretical = Math.min(br * esPercentage(total), o.maxPension);
  const proRata = theoretical * esMonths / total;
  const own = Math.min(br * esPercentage(esMonths), o.maxPension);
  const isOwn = own > proRata;
  return { monthly: Math.max(proRata, own), own: isOwn, capped: (isOwn ? own : theoretical) >= o.maxPension - 1e-9, br, pct: esPercentage(isOwn ? esMonths : total) };
}
