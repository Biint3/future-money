// Work periods: today's job, then breaks and job changes, as a list of segments with a salary path.
// Pure and deterministic (no market randomness), so it is computed once per run.
import { dayFrom, dayOf, yearsBetween, ymd } from './dates';
import type { CareerStep, Inputs, TaxSystemId } from './types';

/**
 * A stretch of time with one salary rule. While `paid`, the yearly salary in a calendar year whose
 * 1 January (or the plan start) is `yearStart` is B·(1+g)^yearsBetween(anchor, max(anchor, yearStart)):
 * raises land on 1 January, as for today's job.
 */
export interface Segment {
  from: number; to: number; paid: boolean;
  B: number; g: number; anchor: number; own: number; emp: number;
  /** index into inputs.career of the step that opened it, -1 for today's job */
  step: number;
}

/** The salary path's yearly amount for the year containing `day` (nominal DKK). */
export function pathSalary(s: Pick<Segment, 'B' | 'g' | 'anchor'>, day: number, start: number): number {
  const jan1 = Math.max(start, dayFrom(ymd(day).y, 1, 1));
  return s.B * Math.pow(1 + s.g, yearsBetween(s.anchor, Math.max(s.anchor, jan1)));
}

/** A step is used when its dates are valid and it starts before the plan ends (jobs: not before today). */
export function stepIgnored(I: Inputs, c: CareerStep, end: number): string | null {
  const start = dayOf(I.startDate), f = dayOf(c.from);
  if (!Number.isFinite(f)) return 'its date is not valid';
  if (f >= end) return 'it starts after the plan ends';
  if (c.kind === 'job' && f < start) return 'it starts before today (today\'s job is set above)';
  if (c.kind === 'move' && f <= start) return 'it is not after today (the country you live in today is set at the top)';
  if (c.kind === 'move' && !c.country) return 'no country is chosen';
  if (c.kind === 'break') {
    const t = dayOf(c.to);
    if (!Number.isFinite(t) || t <= f) return 'it ends before it starts';
    if (t <= start) return 'it is over before today';
  }
  return null;
}

/** Segments from the start date on, in order; the last runs to Infinity. Retirement is applied by the caller. */
export function careerSegments(I: Inputs, end: number): Segment[] {
  const start = dayOf(I.startDate);
  const priceAt = (d: number) => Math.pow(1 + I.inflation, yearsBetween(start, Math.max(start, d)));
  // points in time: breaks end before jobs start, which come before breaks start on the same day
  type Pt = { day: number; ord: number; i: number; kind: 'end' | 'job' | 'start' };
  const pts: Pt[] = [];
  I.career.forEach((c, i) => {
    if (c.kind === 'move' || stepIgnored(I, c, end)) return;
    if (c.kind === 'job') pts.push({ day: dayOf(c.from), ord: 1, i, kind: 'job' });
    else { pts.push({ day: Math.max(start, dayOf(c.from)), ord: 2, i, kind: 'start' }); pts.push({ day: dayOf(c.to), ord: 0, i, kind: 'end' }); }
  });
  pts.sort((a, b) => a.day - b.day || a.ord - b.ord || a.i - b.i);

  let cur: Segment = { from: start, to: Infinity, paid: true, B: I.salary, g: I.salaryGrowth, anchor: start, own: I.pensionOwn, emp: I.pensionEmployer, step: -1 };
  let breakFrom = 0, until = -Infinity, mode: CareerStep['after'] = 'continue';
  const out: Segment[] = [];
  const open = (day: number, change: Partial<Segment>) => {
    if (day > cur.from) out.push({ ...cur, to: day });
    cur = { ...cur, ...change, from: day, to: Infinity };
  };
  const resume = (day: number, step: number) => {
    const ch: Partial<Segment> = { paid: true, step };
    if (mode === 'last') { ch.B = pathSalary(cur, breakFrom, start); ch.anchor = day; }
    until = -Infinity;
    open(day, ch);
  };
  for (const p of pts) {
    const c = I.career[p.i];
    if (p.kind === 'start') {
      if (!cur.paid) { until = Math.max(until, dayOf(c.to)); mode = c.after; continue; } // overlapping breaks merge
      breakFrom = p.day; until = dayOf(c.to); mode = c.after;
      open(p.day, { paid: false, step: p.i });
    } else if (p.kind === 'end') {
      if (!cur.paid && p.day >= until) resume(p.day, cur.step);
    } else {
      if (!cur.paid) resume(p.day, p.i); // a job ends a break early
      const B = c.salaryFrom === 'set' ? c.salary * priceAt(p.day) : pathSalary(cur, p.day, start);
      const anchor = c.salaryFrom === 'set' ? p.day : Math.max(cur.anchor, Math.max(start, dayFrom(ymd(p.day).y, 1, 1)));
      open(p.day, { paid: true, B, anchor, g: c.growth, own: c.pensionOwn, emp: c.pensionEmployer, step: p.i });
    }
  }
  out.push(cur);
  return out;
}

/**
 * The partner's work as inputs shaped like yours, for careerSegments and stepIgnored: their salary, raises and
 * pension rates are today's job, their breaks and job changes the career. They have no moves of their own (the
 * household lives where you do), so a country on a step is ignored.
 */
export function partnerWork(I: Inputs): Inputs {
  return {
    ...I, salary: I.partnerSalary, salaryGrowth: I.partnerGrowth, pensionOwn: I.partnerPensionOwn, pensionEmployer: I.partnerPensionEmployer,
    career: (I.partnerCareer ?? []).map(c => (c.kind === 'move' ? { ...c, kind: 'break' as const, from: '', country: '' as const } : c.country ? { ...c, country: '' as const } : c)),
  };
}

/** Where you live, from the start: the country today, then moves and job changes abroad, in date order. */
export function residence(I: Inputs, end: number): { from: number; id: TaxSystemId }[] {
  const moves: { day: number; id: TaxSystemId; i: number }[] = [];
  I.career.forEach((c, i) => {
    if (c.kind === 'break' || !c.country || stepIgnored(I, c, end)) return;
    moves.push({ day: dayOf(c.from), id: c.country, i });
  });
  moves.sort((a, b) => a.day - b.day || a.i - b.i);
  const out = [{ from: dayOf(I.startDate), id: I.taxSystem }];
  for (const m of moves) {
    const last = out[out.length - 1];
    if (m.day === last.from) last.id = m.id; // two moves the same day: the later one in the list wins
    else if (m.id !== last.id) out.push({ from: m.day, id: m.id });
  }
  // a same-day replacement can leave two equal neighbours
  return out.filter((r, k) => k === 0 || r.id !== out[k - 1].id);
}
