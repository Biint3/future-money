// Headline, KPI row and alerts above the charts.
import { isoOf, planEnd, residence, type McSummary, type Milestones, type RunResult } from '../engine';
import { esc, fmtDate, fmtDecimal, fmtPct, goalName, type View } from './format';
import { crossChecks } from './schema';
import type { Delta } from './scenarioText';
import { countryShort } from './taxNames';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

/** Short country name: "Denmark", "Switzerland, Zürich"; the generic country is "Other country". */
export const shortCountry = countryShort;

/** "Denmark rules", or "Denmark, then Spain from 2032". */
function rulesLine(I: RunResult['inputs']): string {
  const R = residence(I, planEnd(I));
  if (R.length === 1) return `${shortCountry(R[0].id)} rules`;
  return R.map((r, k) => (k === 0 ? shortCountry(r.id) : `${shortCountry(r.id)} from ${isoOf(r.from).slice(0, 4)}`)).join(', then ');
}

/** Monte Carlo result for the KPI row: null before the first run; stale while a newer run is pending. */
export interface McView { summary: McSummary | null; stale: boolean }

/** The break or job change running at an age, for naming a cash gap. */
const stepAt = (res: RunResult, age: number) => res.events.filter(e => (e.kind === 'break' || e.kind === 'pbreak' || e.kind === 'buy') && e.age <= age + 1e-9 && e.age > age - 1.5).at(-1);

/**
 * "Age 58" / "1 M€; 52 in good markets, 66 in bad" from the median path and the simulated markets. `goal`: its name
 * ("1 M€" unless set) and the age to reach it by (0: none), which adds the chance of making it in time.
 */
export function millionKpi(ms: Milestones, s: McSummary | null, stale: boolean, real: boolean, endAge: number, goal: { name: string; age: number } = { name: '1 M€', age: 0 }): [string, string, string] {
  const big = ms.millionEur !== null ? `Age ${ms.millionEur}` : 'Not reached';
  const fresh = !!s && !stale, m = fresh ? (real ? s!.million.real : s!.million.nominal) : null;
  const when = (a: number | null) => (a === null ? `after ${endAge}` : String(a));
  const what = `Net worth reaches ${goal.name}`;
  let sub = !m || m[0] === null ? what
    : ms.millionEur !== null ? `${what}; ${when(m[0])} in good markets, ${when(m[2])} in bad`
    : `${what} only in good markets, by ${m[0]}`;
  if (goal.age > 0) sub += fresh && s!.pGoal ? `; ${fmtPct(real ? s!.pGoal.real : s!.pGoal.nominal)} chance by ${goal.age}` : `; goal: by ${goal.age}`;
  return [big, sub, 'kpi'];
}

/**
 * The headline: the plan's milestones in one line: the earliest age you could stop working (pensions counted), then
 * reaching 1 M€. While the stop age is worked out (undefined), or once retired, financial independence (investments
 * alone pay the costs) stands in for it: side by side the two read as a contradiction, so the KPI below keeps it.
 */
export function milestoneHeadline(res: RunResult, ms: Milestones, stop: number | null | undefined, goal = '1 M€'): string {
  const I = res.inputs, ageNow = Math.floor(res.points[0]?.age ?? res.years[0].age);
  const million = ms.millionEur !== null ? (ms.millionEur <= ageNow ? `Over ${goal} already` : `${goal} at ${ms.millionEur}`) : `${goal} not reached by ${I.endAge}`;
  if (I.retireAge > ageNow && stop !== undefined) {
    return [stop === null ? `Money runs short before ${I.endAge}` : stop <= I.retireAge ? `Could stop working at ${stop}` : `Work until ${stop} for the money to last`, million].join(' · ');
  }
  return [million, ms.fiAge !== null ? `Financially independent at ${ms.fiAge}` : `Not financially independent by ${I.endAge}`].join(' · ');
}
/** The compact strip shown at the top once the header has scrolled away: the same figures, short. */
export interface MiniFacts {
  atRetire: string; retireAge: number; retired: boolean; chance: string | null; endAge: number; ageNow: number;
  fi: number | null; million: number | null; stop: number | null | undefined; debtFree: number | null; hasDebt: boolean;
  /** The goal's name, "1 M€" unless set. */
  goal?: string;
}
export type MiniKey = 'atRetire' | 'chance' | 'million' | 'fi' | 'stop' | 'debtFree';
/** One tile: a short label over a big figure. */
export interface MiniItem { key: MiniKey; label: string; value: string; title?: string }
export function miniItems(f: MiniFacts): MiniItem[] {
  const out: MiniItem[] = [{ key: 'atRetire', label: f.retired ? 'Net worth this year' : `Net worth at ${f.retireAge}`, value: f.atRetire }];
  if (f.chance) out.push({ key: 'chance', label: `Lasts to ${f.endAge}`, value: f.chance, title: `Chance your money lasts to ${f.endAge}, in simulated markets` });
  const g = f.goal ?? '1 M€';
  out.push(f.million === null ? { key: 'million', label: g, value: `not by ${f.endAge}` } : f.million <= f.ageNow ? { key: 'million', label: g, value: 'reached' } : { key: 'million', label: `${g} at`, value: String(f.million) });
  const fiTitle = 'Financial independence: investments alone pay your costs';
  out.push(f.fi === null ? { key: 'fi', label: 'FI', value: `not by ${f.endAge}`, title: fiTitle } : { key: 'fi', label: 'FI at', value: String(f.fi), title: fiTitle });
  if (!f.retired && f.stop !== undefined) {
    out.push(f.stop === null ? { key: 'stop', label: 'Runs short', value: `before ${f.endAge}` }
      : f.stop <= f.retireAge ? { key: 'stop', label: 'Could stop at', value: String(f.stop), title: 'The earliest age you could stop working and still have the money last' }
      : { key: 'stop', label: 'Work to', value: String(f.stop), title: 'Work until this age for the money to last' });
  }
  if (f.hasDebt) out.push(f.debtFree === null ? { key: 'debtFree', label: 'Debt-free', value: `after ${f.endAge}` } : { key: 'debtFree', label: 'Debt-free at', value: String(f.debtFree) });
  return out;
}

/** The strip's figures as numbers (DKK, in the view's basis), to compare before and after an edit. null: not reached; undefined: not known yet. */
export interface MiniNums { atRetire: number; chance: number | null | undefined; million: number | null; fi: number | null; stop: number | null | undefined; debtFree: number | null }
export interface MiniChange { text: string; better: boolean | null }

/**
 * What an edit changed in the strip: each figure against the one before the edit, as the change in the figure itself,
 * with whether that is better. Net worth when it moves by at least 0,5% (and 1.000 kr); the chance by whole percentage
 * points; ages by whole years, sooner (−) being better. A milestone newly reached or lost says so.
 */
export function miniChanges(before: MiniNums, now: MiniNums, money: (dkk: number) => string): Partial<Record<MiniKey, MiniChange>> {
  const out: Partial<Record<MiniKey, MiniChange>> = {};
  const d = now.atRetire - before.atRetire;
  if (Math.abs(d) >= Math.max(1000, Math.abs(before.atRetire) * 0.005)) out.atRetire = { text: `${d > 0 ? '+' : '−'}${money(Math.abs(d))}`, better: d > 0 };
  if (typeof before.chance === 'number' && typeof now.chance === 'number') {
    const p = Math.round(now.chance * 100) - Math.round(before.chance * 100);
    if (p) out.chance = { text: `${p > 0 ? '+' : '−'}${Math.abs(p)} pt${Math.abs(p) === 1 ? '' : 's'}`, better: p > 0 };
  }
  const age = (a: number | null | undefined, b: number | null | undefined, gained: string, lost: string): MiniChange | undefined => {
    if (a === undefined || b === undefined || a === b) return undefined;
    if (a === null) return { text: gained, better: true };
    if (b === null) return { text: lost, better: false };
    // the change in the age itself: −2 yrs is two years sooner, which is better
    const y = b - a, n = Math.abs(y);
    return { text: `${y < 0 ? '−' : '+'}${n} yr${n === 1 ? '' : 's'}`, better: y < 0 };
  };
  const set = (k: MiniKey, c: MiniChange | undefined) => { if (c) out[k] = c; };
  set('million', age(before.million, now.million, 'reached', 'lost'));
  set('fi', age(before.fi, now.fi, 'reached', 'lost'));
  set('stop', age(before.stop, now.stop, 'now lasts', 'runs short'));
  set('debtFree', age(before.debtFree, now.debtFree, 'paid off', 'not paid off'));
  return out;
}

/**
 * Which figures the strip compares with: those of the inputs before the last edit. A new plan shown (a scenario, or
 * today's money against nominal) starts over; the same inputs again (the markets finishing) keep the reference and
 * fill in what was not known. A figure still being worked out when you edit keeps the one known before.
 */
export interface MiniTrack { ref: MiniNums | null; last: { plan: string; inputs: string; nums: MiniNums } | null }
export function trackMini(st: MiniTrack, plan: string, inputs: string, nums: MiniNums): MiniTrack {
  if (!st.last || st.last.plan !== plan) return { ref: null, last: { plan, inputs, nums } };
  if (st.last.inputs === inputs) return { ref: st.ref, last: { plan, inputs, nums } };
  const p = st.last.nums;
  const ref: MiniNums = { ...p, chance: p.chance ?? st.ref?.chance, stop: p.stop === undefined ? st.ref?.stop : p.stop };
  return { ref, last: { plan, inputs, nums } };
}

let miniState: MiniTrack = { ref: null, last: null };
let miniShown = '';
/** When the last edit was made: its chips show for CHIP_MS, then fade out over FADE_MS. */
let editAt = 0, fadeTimer = 0;
export const CHIP_MS = 10_000, FADE_MS = 1_000;

/** The chip of one change, as in the strip; also drawn on the key figures under the headline. */
const chipHtml = (c: MiniChange | undefined) => {
  if (!c) return '';
  const how = c.better === true ? 'better' : c.better === false ? 'worse' : '';
  return `<em class="md${c.better === true ? ' pos' : c.better === false ? ' loss' : ''}" title="${how ? `${how[0].toUpperCase()}${how.slice(1)} since` : 'Since'} your last change">${esc(c.text)}<span class="sr"> since your last change${how ? `, ${how}` : ''}</span></em>`;
};

/** Draws the strip and returns what the last edit changed (empty once its chips have gone). */
function renderMini(f: MiniFacts, nums: MiniNums, plan: string | undefined, inputs: string, v: View): Partial<Record<MiniKey, MiniChange>> {
  const el = document.getElementById('miniK');
  if (!el) return {};
  if (plan !== undefined) {
    const before = miniState.last;
    miniState = trackMini(miniState, plan, inputs, nums);
    if (before && before.plan === plan && before.inputs !== inputs) editAt = Date.now();
  }
  // the chips of an edit stay a few seconds, timed from the edit (a figure filled in later, like the chance, goes with them)
  const left = editAt + CHIP_MS - Date.now();
  const ch = plan !== undefined && miniState.ref && left > 0 ? miniChanges(miniState.ref, nums, d => v.money(d)) : {};
  const sig = JSON.stringify(ch);
  // a highlight when the changes are new (an edit), not when the same ones are drawn again (markets finishing)
  const fresh = sig !== miniShown && sig !== '{}';
  miniShown = sig;
  el.innerHTML = miniItems(f).map(it => {
    const c = ch[it.key];
    const chip = chipHtml(c);
    return `<span class="mk${c && fresh ? ' flash' : ''}${c ? ' moved' : ''}"${it.title ? ` title="${esc(it.title)}"` : ''}><small>${esc(it.label)}</small><span class="mv"><b>${esc(it.value)}</b>${chip}</span></span>`;
  }).join('');
  clearTimeout(fadeTimer);
  if (sig !== '{}') {
    // the chips go from the strip and the key figures together
    const all = (sel: string) => document.querySelectorAll(`#miniK ${sel}, #kpis ${sel}`);
    fadeTimer = window.setTimeout(() => {
      all('.md').forEach(m => m.classList.add('fade'));
      el.querySelectorAll('.mk.moved').forEach(m => m.classList.remove('moved'));
      fadeTimer = window.setTimeout(() => { all('.md').forEach(m => m.remove()); miniShown = ''; }, FADE_MS);
    }, Math.max(0, left));
  }
  return ch;
}

/** Which strip figure each key figure under the headline is, in their order (net worth, chance, FI, goal, debt-free). */
export const KPI_MINI: MiniKey[] = ['atRetire', 'chance', 'fi', 'million', 'debtFree'];

export function setHeadline(res: RunResult, ms: Milestones, stop: number | null | undefined, goal?: string): void {
  // one unit per milestone, so a line never breaks inside one (on a phone: one per line)
  byId('headline').innerHTML = milestoneHeadline(res, ms, stop, goal).split('\u2002·\u2002').map(x => `<span class="hm">${esc(x)}</span>`).join(' ');
}

/** A KPI's comparison with the baseline, under its label. */
const deltaHtml = (d: Delta | null | undefined) => (!d ? '' : `<span class="kd${d.better === true ? ' pos' : d.better === false ? ' loss' : ''}">${esc(d.text).replace(/^([▲▼]) /, '<span aria-hidden="true">$1 </span>')}${d.better === null ? '' : `<span class="sr"> (${d.better ? 'better' : 'worse'})</span>`}</span>`);

/** `deltas`: in a scenario, each KPI against the baseline (scenarioText.kpiDeltas). */
/** `plan`: which plan is shown and how (scenario, today's money or nominal), `inputs` its inputs as a key: the strip
 * shows what an edit changed while the plan stays the same. */
export function renderSummary(res: RunResult, ms: Milestones, v: View, mc: McView, stop?: number | null, deltas?: (Delta | null)[], plan?: { id: string; inputs: string }): void {
  const Y = res.years, I = res.inputs, s = mc.summary, stale = !s || mc.stale;
  const ageNow = Math.floor(res.points[0]?.age ?? Y[0].age);
  const retired = I.retireAge <= ageNow;
  const ret = retired ? Y[0] : Y.find(r => r.age === I.retireAge) || Y[Y.length - 1];
  const atRet = v.money(v.basis(ret, ret.netWorth));
  const goal = goalName(I, v);
  setHeadline(res, ms, stop, goal);
  byId('subline').textContent = [
    retired ? `${atRet} at the end of this year` : `${atRet} when you retire at ${I.retireAge}`,
    v.basisLabel === "today's money" ? "today's money" : 'nominal',
    rulesLine(I),
    `from today, ${fmtDate(I.startDate)}`,
  ].join('\u2002·\u2002');
  const cls = stale ? 'kpi stale' : 'kpi';
  const age = (a: number | null) => (a === null ? `after ${I.endAge}` : String(a));
  const fiTxt = ms.fiAge ? `Age ${ms.fiAge}` : 'Not reached';
  const rule = `Financial independence: investments alone pay your costs (${fmtDecimal(I.swr * 100, 1)}% rule)`;
  const fiSub = !s || mc.stale || s.fiP10 === null ? rule
    : ms.fiAge ? `${rule}; ${age(s.fiP10)} in good markets, ${age(s.fiP90)} in bad`
    : `${rule}; only in good markets, by ${s.fiP10}`;
  const kp: [string, string, string][] = [
    [v.money(ms.atRetire), retired ? 'Net worth at the end of this year' : `Net worth when you retire at ${I.retireAge}`, 'kpi'],
    [s ? fmtPct(s.pLasts) : '…', `Chance your money lasts ${retired ? '' : 'from retirement '}to ${I.endAge} (${(s?.runs ?? 1000).toLocaleString('da-DK')} markets)`, cls],
    [fiTxt, fiSub, 'kpi'],
    millionKpi(ms, s, mc.stale, v.real, I.endAge, { name: goal, age: I.goalAge ?? 0 }),
    [ms.debtFree ? `Age ${ms.debtFree}` : (Y.some(r => r.debt > 1) ? `After ${I.endAge}` : 'No loans'), 'Debt-free', 'kpi'],
  ];
  const hasDebt = Y.some(r => r.debt > 1), fresh = !!s && !mc.stale;
  const moved = renderMini({ atRetire: atRet, retireAge: I.retireAge, retired, chance: fresh ? fmtPct(s!.pLasts) : null, endAge: I.endAge, ageNow,
    fi: ms.fiAge, million: ms.millionEur, stop, debtFree: ms.debtFree, hasDebt, goal },
  { atRetire: v.basis(ret, ret.netWorth), chance: fresh ? s!.pLasts : undefined, million: ms.millionEur, fi: ms.fiAge, stop: retired ? null : stop, debtFree: hasDebt ? ms.debtFree : null },
  plan?.id, plan?.inputs ?? '', v);
  byId('kpis').innerHTML = kp.map(([b, t, c], i) => `<div class="${c}"${c.includes('stale') ? ' aria-busy="true"' : ''}><b>${esc(b)}${chipHtml(moved[KPI_MINI[i]])}</b><span>${esc(t)}</span>${deltaHtml(deltas?.[i])}</div>`).join('');

  const al: string[] = [];
  if (res.gap) {
    const g = res.gap, e = stepAt(res, g.age), m = Math.max(1, Math.round(g.months));
    const often = s && !mc.stale && Number.isFinite(s.pGap) ? ` It happens in ${fmtPct(s.pGap)} of simulated markets.` : '';
    al.push(`Short of cash at age ${g.age}${e ? `, ${e.kind === 'buy' ? `after buying ${e.name}` : `during ${e.kind === 'pbreak' ? 'the partner\'s ' : ''}"${e.name}"`}` : ''}: up to ${v.money(g.worst)} for about ${m} month${m === 1 ? '' : 's'}, with no investments left to sell. The plan goes into overdraft until income catches up: save more beforehand, ${e?.kind === 'break' || e?.kind === 'pbreak' ? 'shorten the break' : 'buy later or borrow more'} or spend less.${often}`);
  }
  if (res.ranOutRetired !== null) al.push(`In retirement, cash and investments run out at age ${res.ranOutRetired}. Lower spending, retire later or save more.`);
  if (res.buyShortfall > 0 && !res.gap) al.push(`The home purchase in ${res.buyShortfallYear} needs ${v.money(res.buyShortfall)} more cash than you have, so the model goes into overdraft.`);
  const lowCash = Y.find(r => r.working && r.cash < 0);
  if (lowCash && !res.buyShortfall && !res.gap) al.push(`Cash goes negative at age ${lowCash.age}: spending exceeds income.`);
  for (const w of crossChecks(I)) if (w.level === 'warn') al.push(w.msg);
  byId('alerts').innerHTML = al.map(a => `<div class="warn">${esc(a)}</div>`).join('');
}
