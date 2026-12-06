// Moving a timeline event: dragged on the net worth chart or nudged from the event panel. Which input
// an event moves, and the rules for where it can land. Pure (no DOM), unit-tested.
import { ageOn, birthday, dayFrom, dayOf, isoOf, planEnd, ymd, type Inputs, type PlanEvent } from '../engine';
import { partnerStepAt, stepAt } from './eventInfo';
import { fmtDate } from './format';

/** 'at': the event's date. A break moves by its first day ('from'), its return to work ('to') or as a whole ('span'). */
export type Edge = 'at' | 'from' | 'to' | 'span';

export interface Moved {
  inputs: Inputs;
  /** The day the moved edge lands on, after the rules. */
  day: number;
  /** The days to mark while dragging: a break's first day and return to work, else `day`. */
  days: number[];
  /** Where the event now sits: "Buy Flat on 01.06.2031", "Retire at 62 (14.03.2058)". */
  text: string;
  /** Just the when, for "… moved to …": "01.06.2031", "age 62 (14.03.2058)", "01.06.2030–01.01.2031". */
  where: string;
}

/** Yours or the partner's work changes, and which one an event is. */
const stepOf = (I: Inputs, e: PlanEvent): { list: 'career' | 'partnerCareer'; k: number } =>
  e.kind === 'pbreak' || e.kind === 'pjob' ? { list: 'partnerCareer', k: partnerStepAt(I, e) } : { list: 'career', k: stepAt(I, e) };
const stepFor = (I: Inputs, e: PlanEvent) => { const s = stepOf(I, e); return (I[s.list] ?? [])[s.k]; };

const homeOf = (I: Inputs, e: PlanEvent) => I.homes.findIndex(h => h.name === e.name);
const childOf = (I: Inputs, e: PlanEvent) => { const i = +e.name.replace(/\D/g, '') - 1; return i >= 0 && i < I.children.length ? i : -1; };

/** The age inputs behind age events, the date of birth they count from, and their form bounds. */
const AGE: Partial<Record<PlanEvent['kind'], { key: 'retireAge' | 'payoutAge' | 'statePensionAge' | 'partnerRetireAge'; birth: 'birthDate' | 'partnerBirth'; min: number; max: number; label: string }>> = {
  retire: { key: 'retireAge', birth: 'birthDate', min: 16, max: 110, label: 'Retire' },
  payout: { key: 'payoutAge', birth: 'birthDate', min: 40, max: 100, label: 'Pension payouts start' },
  state: { key: 'statePensionAge', birth: 'birthDate', min: 60, max: 80, label: 'State pension starts' },
  partner: { key: 'partnerRetireAge', birth: 'partnerBirth', min: 30, max: 100, label: 'Partner stops working' },
};

/** How an event can be moved; [] when it cannot (a child already born, a home owned today, a step that started before today). */
export function moveEdges(I: Inputs, e: PlanEvent): Edge[] {
  const today = I.startDate;
  switch (e.kind) {
    case 'buy': { const h = I.homes[homeOf(I, e)]; return h && !h.ownedNow ? ['at'] : []; }
    case 'sell': case 'refi': return homeOf(I, e) >= 0 ? ['at'] : [];
    case 'job': case 'move': case 'pjob': { const c = stepFor(I, e); return c && c.from > today ? ['at'] : []; }
    case 'break': case 'pbreak': { const c = stepFor(I, e); return c && c.from > today ? ['from', 'to', 'span'] : []; }
    case 'child': { const i = childOf(I, e); return i >= 0 && I.children[i] > today ? ['at'] : []; }
    case 'together': return I.partnerFrom > today ? ['at'] : [];
    default: return AGE[e.kind] ? ['at'] : [];
  }
}

/** The day an edge sits on now. */
export function edgeDay(I: Inputs, e: PlanEvent, edge: Edge): number {
  if ((e.kind === 'break' || e.kind === 'pbreak') && edge === 'to') { const c = stepFor(I, e); if (c) return dayOf(c.to); }
  return dayOf(e.date);
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** The same day of the month `n` months later (the last day of a shorter month). */
export function addMonths(day: number, n: number): number {
  const d = ymd(day), m = d.m - 1 + n, y = d.y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12 + 1;
  const last = dayFrom(y, mm + 1, 1) - dayFrom(y, mm, 1);
  return dayFrom(y, mm, Math.min(d.d, last));
}

/**
 * Moves an event so that `edge` lands on `day` (from the chart: the 1st of a month). Dates stay after
 * today and before the plan ends, a sale after its purchase and refinancing between the two, a break
 * ends after it starts; ages land on the nearest birthday inside the plan and the form's bounds. A job
 * that starts the day a break ends moves with the break's end. null when the event cannot move.
 */
export function moveEvent(I: Inputs, e: PlanEvent, edge: Edge, day: number): Moved | null {
  if (!moveEdges(I, e).includes(edge) || !Number.isFinite(day)) return null;
  const start = dayOf(I.startDate), end = planEnd(I), lo = start + 1, hi = end - 1;
  const out: Inputs = { ...I, homes: I.homes.map(h => ({ ...h })), career: I.career.map(c => ({ ...c })), partnerCareer: (I.partnerCareer ?? []).map(c => ({ ...c })), children: [...I.children] };
  const age = AGE[e.kind];
  if (age) {
    const birth = dayOf(I[age.birth]);
    const a0 = ageOn(birth, day), near = day - birthday(birth, a0) <= birthday(birth, a0 + 1) - day ? a0 : a0 + 1;
    const a = clamp(near, Math.max(age.min, ageOn(birth, start) + 1), Math.min(age.max, ageOn(birth, hi)));
    out[age.key] = a;
    const on = fmtDate(isoOf(birthday(birth, a)));
    return { inputs: out, day: birthday(birth, a), days: [birthday(birth, a)], text: `${age.label} at ${a} (${on})`, where: `age ${a} (${on})` };
  }
  const { list, k } = stepOf(I, e), steps = out[list], who = list === 'partnerCareer' ? 'Partner: ' : '';
  switch (e.kind) {
    case 'buy': case 'sell': case 'refi': {
      const h = out.homes[homeOf(I, e)];
      const bought = h.ownedNow ? start : dayOf(h.buyDate), sold = h.sell ? dayOf(h.sellDate) : end, refi = h.refi ? dayOf(h.refiDate) : NaN;
      let d: number;
      if (e.kind === 'buy') { d = clamp(day, lo, Math.min(hi, sold - 1, Number.isFinite(refi) ? refi - 1 : hi)); h.buyDate = isoOf(d); }
      else if (e.kind === 'sell') { d = clamp(day, Math.max(lo, bought + 1, Number.isFinite(refi) ? refi + 1 : lo), hi); h.sellDate = isoOf(d); }
      else { d = clamp(day, Math.max(lo, bought + 1), Math.min(hi, sold - 1)); h.refiDate = isoOf(d); }
      const verb = e.kind === 'buy' ? 'Buy' : e.kind === 'sell' ? 'Sell' : 'Refinance';
      return { inputs: out, day: d, days: [d], text: `${verb} ${h.name} on ${fmtDate(isoOf(d))}`, where: fmtDate(isoOf(d)) };
    }
    case 'job': case 'move': case 'pjob': {
      const d = clamp(day, lo, hi);
      steps[k].from = isoOf(d);
      return { inputs: out, day: d, days: [d], text: `${who}${e.kind === 'move' ? `Move to ${e.name}` : `${e.name} starts`} on ${fmtDate(isoOf(d))}`, where: fmtDate(isoOf(d)) };
    }
    case 'break': case 'pbreak': {
      const c = steps[k], from = dayOf(c.from), to = dayOf(c.to);
      let f = from, t = to;
      if (edge === 'from') f = clamp(day, lo, to - 1);
      else if (edge === 'to') t = clamp(day, from + 1, Math.max(hi, from + 1));
      else {
        // whole months, so a break from the 1st to the 1st stays on the 1st
        const near = (x: number) => { const a = ymd(from), b = ymd(x); let n = (b.y - a.y) * 12 + b.m - a.m; if (Math.abs(addMonths(from, n + 1) - x) < Math.abs(addMonths(from, n) - x)) n++; if (Math.abs(addMonths(from, n - 1) - x) < Math.abs(addMonths(from, n) - x)) n--; return n; };
        let n = near(day);
        while (addMonths(from, n) < lo) n++;
        while (n > 0 && addMonths(to, n) > Math.max(hi, to)) n--;
        f = addMonths(from, n); t = addMonths(to, n);
      }
      c.from = isoOf(f); c.to = isoOf(t);
      // the job you go back to after the break starts the day it ends
      if (t !== to) steps.forEach((j, i) => { if (i !== k && j.kind === 'job' && j.from === I[list][k].to) j.from = isoOf(t); });
      return { inputs: out, day: edge === 'to' ? t : f, days: [f, t], text: `${who}${c.name}: ${fmtDate(isoOf(f))} to ${fmtDate(isoOf(t))}`, where: `${fmtDate(isoOf(f))}–${fmtDate(isoOf(t))}` };
    }
    case 'together': {
      const d = clamp(day, lo, hi);
      out.partnerFrom = isoOf(d);
      return { inputs: out, day: d, days: [d], text: `Move in together on ${fmtDate(isoOf(d))}`, where: fmtDate(isoOf(d)) };
    }
    case 'child': {
      const d = clamp(day, lo, hi), i = childOf(I, e);
      out.children[i] = isoOf(d);
      return { inputs: out, day: d, days: [d], text: `${e.name} born on ${fmtDate(isoOf(d))}`, where: fmtDate(isoOf(d)) };
    }
  }
  return null;
}

/** Moves an event by whole months (12 for a year; age events move by whole years). */
export const nudgeEvent = (I: Inputs, e: PlanEvent, edge: Edge, months: number): Moved | null =>
  moveEvent(I, e, edge, addMonths(edgeDay(I, e, edge), months));

/** Whether an event moves by years only (it is an age). */
export const movesByAge = (e: PlanEvent): boolean => !!AGE[e.kind];
