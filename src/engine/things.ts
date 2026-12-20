// Things you own (a car, furniture, a watch, art): each value follows its own rule from today's value. They count in
// net worth only: never sold or spent, no tax, no market shocks. The rules are Kontoro's ("Things you own"), so the
// two apps value a thing the same way.
import { dayOf, yearsBetween } from './dates';
import type { Thing } from './types';

/** A thing's value `t` years after the start date (on the month scale), from its value then; `start` is that day. */
export function thingValue(x: Thing, start: number, t: number): number {
  const v0 = Math.max(0, x.value);
  if (t <= 0) return v0;
  switch (x.rule) {
    case 'declining': return Math.max(v0 * Math.pow(1 - Math.min(1, Math.max(0, x.perYear)), t), Math.min(Math.max(0, x.floor), v0));
    case 'growing': return v0 * Math.pow(1 + Math.max(0, x.perYear), t);
    case 'straight': {
      // a value already below the residual stays; a date already past means it is there
      const end = Math.min(Math.max(0, x.residual), v0), span = yearsBetween(start, dayOf(x.until));
      if (!(span > 0)) return end;
      return v0 - (v0 - end) * Math.min(1, t / span);
    }
    default: return v0;
  }
}

/** All things' value on a day (`start`: the plan's start day). */
export function thingsAt(things: readonly Thing[], start: number, day: number): number {
  if (!things.length) return 0;
  const t = yearsBetween(start, day);
  let s = 0;
  for (const x of things) s += thingValue(x, start, t);
  return s;
}
