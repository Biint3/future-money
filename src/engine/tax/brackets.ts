/** A progressive table: [upper bound of the bracket, marginal rate], the last bound Infinity. */
export type Brackets = readonly (readonly [number, number])[];

/** Tax on `x` by a progressive table whose bounds are multiplied by `s` (currency and indexation). */
export function progressive(x: number, table: Brackets, s = 1): number {
  let tax = 0, lo = 0;
  for (const [hi, rate] of table) {
    const top = hi * s;
    if (x <= lo) break;
    tax += (Math.min(x, top) - lo) * rate;
    lo = top;
  }
  return tax;
}
