import { describe, it, expect } from 'vitest';
import {
  run, rngNormal, correlatedShocks, monteCarlo, percentile, nearestRank, fiAgeOf, EXAMPLE_DEFAULTS, type Inputs,
} from '../src/engine';

const D: Inputs = EXAMPLE_DEFAULTS;
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const corr = (a: number[], b: number[]) => {
  const ma = mean(a), mb = mean(b);
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return ab / Math.sqrt(aa * bb);
};

describe('seeded normal draws', () => {
  // Standard normal: mean 0, sd 1. With n draws the sample mean has sd 1/√n, so the bounds
  // below are about 3–4 standard errors wide.
  it('are standard normal within one stream', () => {
    const g = rngNormal(42), x = Array.from({ length: 20000 }, () => g());
    expect(Math.abs(mean(x))).toBeLessThan(0.03);
    expect(Math.abs(sd(x) - 1)).toBeLessThan(0.03);
    expect(x.filter(v => Math.abs(v) < 1).length / x.length).toBeCloseTo(0.6827, 1); // ±1σ holds 68.27%
  });
  it('are standard normal across consecutive seeds (first draw of seeds 1…2000)', () => {
    // Regression: the old Park–Miller generator gave sd ≈ 2.4 here, because its first
    // uniform is 16807·seed / (2³¹ − 1), which is tiny for small seeds.
    const x = Array.from({ length: 2000 }, (_, i) => rngNormal(i + 1)());
    expect(Math.abs(mean(x))).toBeLessThan(0.1);
    expect(Math.abs(sd(x) - 1)).toBeLessThan(0.06);
  });
  it('repeat for the same seed', () => {
    const a = rngNormal(7), b = rngNormal(7);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
  });
});

describe('correlated stock/pension/home shocks', () => {
  const sample = (rho: number, n = 40000, rhoHome = 0) => {
    const draw = correlatedShocks(rngNormal(3), rho, rhoHome), s: number[] = [], p: number[] = [], h: number[] = [];
    for (let i = 0; i < n; i++) { const [a, b, c] = draw(); s.push(a); p.push(b); h.push(c); }
    return { s, p, h };
  };
  it('give home prices their own correlation with stocks, and ρp·ρh with pension', () => {
    // home = ρh·Z + √(1−ρh²)·η → corr(stocks, home) = ρh; cov(pension, home) = ρp·ρh
    const { s, p, h } = sample(0.8, 40000, 0.3);
    expect(Math.abs(corr(s, h) - 0.3)).toBeLessThan(0.015);
    expect(Math.abs(corr(p, h) - 0.24)).toBeLessThan(0.015);
    expect(Math.abs(sd(h) - 1)).toBeLessThan(0.02);
  });
  it('have the requested correlation and unit variance (ρ = 0.8)', () => {
    // pension = ρ·Z + √(1−ρ²)·ε → var = ρ² + 1 − ρ² = 1, cov(Z, pension) = ρ
    const { s, p } = sample(0.8);
    expect(corr(s, p)).toBeCloseTo(0.8, 1);
    expect(Math.abs(corr(s, p) - 0.8)).toBeLessThan(0.01);
    expect(Math.abs(sd(p) - 1)).toBeLessThan(0.02);
  });
  it('are identical at ρ = 1, mirrored at ρ = −1 and uncorrelated at ρ = 0', () => {
    const one = sample(1, 100);
    expect(one.p).toEqual(one.s);
    const neg = sample(-1, 100);
    neg.s.forEach((x, i) => expect(neg.p[i]).toBeCloseTo(-x, 12));
    const zero = sample(0);
    expect(Math.abs(corr(zero.s, zero.p))).toBeLessThan(0.02);
  });
});

describe('seeded run', () => {
  it('equals the median path when both volatilities are zero', () => {
    // exp(ln(1+μ)/12 + 0·z) − 1 = (1+μ)^(1/12) − 1
    const flat = { ...D, eqVol: 0, penVol: 0, homeVol: 0 };
    const a = run(flat), b = run(flat, { seed: 11 });
    a.years.forEach((r, i) => expect(b.years[i].netWorth / r.netWorth).toBeCloseTo(1, 9));
  });
  it('moves pension with stocks when ρ = 1 and not when ρ = −1', () => {
    // Over 10 years with no contributions: log-growth of ASK vs. pension per seed
    const base = { ...D, salary: 0, invest: 0, buy: false, cash: 1e7, ask: 1e5, pension: 1e5, endAge: 39, retireAge: 100, payoutAge: 100, sweep: false };
    const growth = (rho: number) => {
      const s: number[] = [], p: number[] = [];
      for (let seed = 1; seed <= 300; seed++) {
        const y = run({ ...base, retCorr: rho }, { seed }).years.at(-1)!;
        s.push(Math.log(y.ask)); p.push(Math.log(y.pension));
      }
      return corr(s, p);
    };
    expect(growth(1)).toBeGreaterThan(0.95);   // taxes on gains blur it slightly
    expect(growth(-1)).toBeLessThan(-0.9);
  });
});

describe('percentiles', () => {
  it('interpolate linearly between ranks (PERCENTILE.INC)', () => {
    const x = [1, 2, 3, 4]; // position (n−1)·p = 3p
    expect(percentile(x, 0)).toBe(1);
    expect(percentile(x, 0.1)).toBeCloseTo(1.3, 12);  // 0.3 → 1 + 0.3·(2−1)
    expect(percentile(x, 0.5)).toBeCloseTo(2.5, 12);  // 1.5 → 2 + 0.5·(3−2)
    expect(percentile(x, 0.9)).toBeCloseTo(3.7, 12);  // 2.7 → 3 + 0.7·(4−3)
    expect(percentile(x, 1)).toBe(4);
    expect(percentile([5], 0.9)).toBe(5);
  });
  it('use the nearest rank for ages', () => {
    const ages = [42, 43, 44, 45, 46, 47, 48, 49, 50, Infinity]; // n = 10
    expect(nearestRank(ages, 0.1)).toBe(42);       // ⌈1⌉ → 1st
    expect(nearestRank(ages, 0.5)).toBe(46);       // ⌈5⌉ → 5th
    expect(nearestRank(ages, 0.9)).toBe(50);       // ⌈9⌉ → 9th
    expect(nearestRank(ages, 0.95)).toBe(Infinity); // ⌈9.5⌉ → 10th
  });
});

describe('Monte Carlo summary', () => {
  it('collapses to the median path when nothing is random', () => {
    const flat = { ...D, eqVol: 0, penVol: 0, homeVol: 0 }, det = run(flat), mc = monteCarlo(flat, 20);
    det.years.forEach((r, i) => {
      for (const k of ['p10', 'p50', 'p90'] as const) expect(mc.nominal[k][i] / r.netWorth).toBeCloseTo(1, 9);
    });
    expect(mc.fiP10).toBe(fiAgeOf(det));
    expect(mc.fiP90).toBe(fiAgeOf(det));
    expect(mc.pLasts).toBe(det.ranOutRetired === null ? 1 : 0);
    expect(mc.pGap).toBe(det.gap === null ? 0 : 1);
  });
  const mc = monteCarlo(D, 300);
  it('orders the bands P10 ≤ P25 ≤ P50 ≤ P75 ≤ P90 at every age', () => {
    mc.ages.forEach((_, i) => {
      const b = mc.nominal;
      expect(b.p10[i]).toBeLessThanOrEqual(b.p25[i]);
      expect(b.p25[i]).toBeLessThanOrEqual(b.p50[i]);
      expect(b.p50[i]).toBeLessThanOrEqual(b.p75[i]);
      expect(b.p75[i]).toBeLessThanOrEqual(b.p90[i]);
    });
  });
  it("gives today's-money bands as nominal ÷ (1 + inflation)^years", () => {
    mc.ages.forEach((_, i) => {
      const defl = Math.pow(1 + D.inflation, i + 1); // balances at the end of year i, starting 1 January
      expect(mc.real.p50[i] * defl / mc.nominal.p50[i]).toBeCloseTo(1, 12);
    });
  });
  it('is reproducible and widens over time', () => {
    expect(monteCarlo(D, 300)).toEqual(mc);
    const spread = (i: number) => mc.real.p90[i] - mc.real.p10[i];
    expect(spread(30)).toBeGreaterThan(spread(5));
  });
  it('orders the FI ages and keeps probabilities in [0, 1]', () => {
    expect(mc.fiP10!).toBeLessThanOrEqual(mc.fiP50 ?? Infinity);
    expect(mc.fiP50 ?? Infinity).toBeLessThanOrEqual(mc.fiP90 ?? Infinity);
    for (const p of [mc.pLasts, mc.pFi]) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
  });
  it('widens the bands when home prices vary', () => {
    const spread = (homeVol: number) => { const m = monteCarlo({ ...D, homeVol }, 200); return m.real.p90.at(-1)! - m.real.p10.at(-1)!; };
    expect(spread(0.1)).toBeGreaterThan(spread(0));
  });
  it('varies only the homes when stocks and pension are fixed', () => {
    const m = monteCarlo({ ...D, eqVol: 0, penVol: 0, homeVol: 0.1 }, 100);
    const i = 2028 - 2027;          // purchase year: the price is fixed then
    expect(m.nominal.p90[i - 1] - m.nominal.p10[i - 1]).toBeCloseTo(0, 6);
    expect(m.nominal.p90.at(-1)!).toBeGreaterThan(m.nominal.p10.at(-1)!);
  });
  it('gives each home its value band: none before buying, a point with fixed prices, wider with volatility', () => {
    const det = run({ ...D, homeVol: 0 }), flat = monteCarlo({ ...D, homeVol: 0 }, 20).homes[0];
    const k = det.years.findIndex(r => r.homes[0].owned), last = det.years.length - 1;
    expect(k).toBeGreaterThan(0);
    expect(flat.p50[k - 1]).toBeNull();
    expect(flat.p10[last]).toBeCloseTo(det.years[last].homes[0].value, 2);
    expect(flat.p90[last]).toBeCloseTo(det.years[last].homes[0].value, 2);
    const vol = monteCarlo({ ...D, homeVol: 0.1 }, 200).homes[0];
    expect(vol.p10[last]!).toBeLessThan(vol.p50[last]!);
    expect(vol.p50[last]!).toBeLessThan(vol.p90[last]!);
  });
  it('reports 0% when spending is impossible in every market', () => {
    expect(monteCarlo({ ...D, living: 80000, homes: [] }, 50).pLasts).toBe(0);
  });
});
