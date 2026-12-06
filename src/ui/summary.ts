// Headline, KPI row and alerts above the charts.
import { isoOf, planEnd, residence, type McSummary, type Milestones, type RunResult } from '../engine';
import { esc, fmtDate, fmtDecimal, fmtPct, type View } from './format';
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
const stepAt = (res: RunResult, age: number) => res.events.filter(e => (e.kind === 'break' || e.kind === 'buy') && e.age <= age + 1e-9 && e.age > age - 1.5).at(-1);

/** "Age 58" / "1 M€; 52 in good markets, 66 in bad" from the median path and the simulated markets. */
export function millionKpi(ms: Milestones, s: McSummary | null, stale: boolean, real: boolean, endAge: number): [string, string, string] {
  const big = ms.millionEur !== null ? `Age ${ms.millionEur}` : 'Not reached';
  const m = s && !stale ? (real ? s.million.real : s.million.nominal) : null;
  const when = (a: number | null) => (a === null ? `after ${endAge}` : String(a));
  const sub = !m || m[0] === null ? 'Net worth reaches 1 M€'
    : ms.millionEur !== null ? `Net worth reaches 1 M€; ${when(m[0])} in good markets, ${when(m[2])} in bad`
    : `Net worth reaches 1 M€ only in good markets, by ${m[0]}`;
  return [big, sub, 'kpi'];
}

/**
 * The headline: the plan's milestones in one line: the earliest age you could stop working (pensions counted), then
 * reaching 1 M€. While the stop age is worked out (undefined), or once retired, financial independence (investments
 * alone pay the costs) stands in for it: side by side the two read as a contradiction, so the KPI below keeps it.
 */
export function milestoneHeadline(res: RunResult, ms: Milestones, stop: number | null | undefined): string {
  const I = res.inputs, ageNow = Math.floor(res.points[0]?.age ?? res.years[0].age);
  const million = ms.millionEur !== null ? (ms.millionEur <= ageNow ? 'Over 1 M€ already' : `1 M€ at ${ms.millionEur}`) : `1 M€ not reached by ${I.endAge}`;
  if (I.retireAge > ageNow && stop !== undefined) {
    return [stop === null ? `Money runs short before ${I.endAge}` : stop <= I.retireAge ? `Could stop working at ${stop}` : `Work until ${stop} for the money to last`, million].join(' · ');
  }
  return [million, ms.fiAge !== null ? `Financially independent at ${ms.fiAge}` : `Not financially independent by ${I.endAge}`].join(' · ');
}
/** The compact strip shown at the top once the header has scrolled away: the same figures, short. */
export interface MiniFacts {
  atRetire: string; retireAge: number; retired: boolean; chance: string | null; endAge: number; ageNow: number;
  fi: number | null; million: number | null; stop: number | null | undefined; debtFree: number | null; hasDebt: boolean;
}
export function miniItems(f: MiniFacts): string[] {
  const out = [f.retired ? `<b>${esc(f.atRetire)}</b> this year` : `<b>${esc(f.atRetire)}</b> at ${f.retireAge}`];
  if (f.chance) out.push(`<b>${esc(f.chance)}</b> lasts to ${f.endAge}`);
  out.push(f.million === null ? `1 M€ <b>not by ${f.endAge}</b>` : f.million <= f.ageNow ? '<b>Over 1 M€</b>' : `1 M€ at <b>${f.million}</b>`);
  out.push(f.fi === null ? `FI <b>not by ${f.endAge}</b>` : `FI at <b>${f.fi}</b>`);
  if (!f.retired && f.stop !== undefined) out.push(f.stop === null ? `<b>Runs short</b> before ${f.endAge}` : f.stop <= f.retireAge ? `Could stop at <b>${f.stop}</b>` : `Work to <b>${f.stop}</b>`);
  if (f.hasDebt) out.push(f.debtFree === null ? `Debt-free <b>after ${f.endAge}</b>` : `Debt-free at <b>${f.debtFree}</b>`);
  return out;
}

export function setHeadline(res: RunResult, ms: Milestones, stop: number | null | undefined): void {
  // one unit per milestone, so a line never breaks inside one (on a phone: one per line)
  byId('headline').innerHTML = milestoneHeadline(res, ms, stop).split('\u2002·\u2002').map(x => `<span class="hm">${esc(x)}</span>`).join(' ');
}

/** A KPI's comparison with the baseline, under its label. */
const deltaHtml = (d: Delta | null | undefined) => (!d ? '' : `<span class="kd${d.better === true ? ' pos' : d.better === false ? ' loss' : ''}">${esc(d.text).replace(/^([▲▼]) /, '<span aria-hidden="true">$1 </span>')}${d.better === null ? '' : `<span class="sr"> (${d.better ? 'better' : 'worse'})</span>`}</span>`);

/** `deltas`: in a scenario, each KPI against the baseline (scenarioText.kpiDeltas). */
export function renderSummary(res: RunResult, ms: Milestones, v: View, mc: McView, stop?: number | null, deltas?: (Delta | null)[]): void {
  const Y = res.years, I = res.inputs, s = mc.summary, stale = !s || mc.stale;
  const ageNow = Math.floor(res.points[0]?.age ?? Y[0].age);
  const retired = I.retireAge <= ageNow;
  const ret = retired ? Y[0] : Y.find(r => r.age === I.retireAge) || Y[Y.length - 1];
  const atRet = v.money(v.basis(ret, ret.netWorth));
  setHeadline(res, ms, stop);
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
    millionKpi(ms, s, mc.stale, v.real, I.endAge),
    [ms.debtFree ? `Age ${ms.debtFree}` : (Y.some(r => r.debt > 1) ? `After ${I.endAge}` : 'No loans'), 'Debt-free', 'kpi'],
  ];
  const mini = document.getElementById('miniK');
  if (mini) mini.innerHTML = miniItems({ atRetire: atRet, retireAge: I.retireAge, retired, chance: s && !mc.stale ? fmtPct(s.pLasts) : null, endAge: I.endAge, ageNow,
    fi: ms.fiAge, million: ms.millionEur, stop, debtFree: ms.debtFree, hasDebt: Y.some(r => r.debt > 1) }).map(x => `<span>${x}</span>`).join('');
  byId('kpis').innerHTML = kp.map(([b, t, c], i) => `<div class="${c}"${c.includes('stale') ? ' aria-busy="true"' : ''}><b>${esc(b)}</b><span>${esc(t)}</span>${deltaHtml(deltas?.[i])}</div>`).join('');

  const al: string[] = [];
  if (res.gap) {
    const g = res.gap, e = stepAt(res, g.age), m = Math.max(1, Math.round(g.months));
    const often = s && !mc.stale && Number.isFinite(s.pGap) ? ` It happens in ${fmtPct(s.pGap)} of simulated markets.` : '';
    al.push(`Short of cash at age ${g.age}${e ? `, ${e.kind === 'buy' ? `after buying ${e.name}` : `during "${e.name}"`}` : ''}: up to ${v.money(g.worst)} for about ${m} month${m === 1 ? '' : 's'}, with no investments left to sell. The plan goes into overdraft until income catches up: save more beforehand, ${e?.kind === 'break' ? 'shorten the break' : 'buy later or borrow more'} or spend less.${often}`);
  }
  if (res.ranOutRetired !== null) al.push(`In retirement, cash and investments run out at age ${res.ranOutRetired}. Lower spending, retire later or save more.`);
  if (res.buyShortfall > 0 && !res.gap) al.push(`The home purchase in ${res.buyShortfallYear} needs ${v.money(res.buyShortfall)} more cash than you have, so the model goes into overdraft.`);
  const lowCash = Y.find(r => r.working && r.cash < 0);
  if (lowCash && !res.buyShortfall && !res.gap) al.push(`Cash goes negative at age ${lowCash.age}: spending exceeds income.`);
  for (const w of crossChecks(I)) if (w.level === 'warn') al.push(w.msg);
  byId('alerts').innerHTML = al.map(a => `<div class="warn">${esc(a)}</div>`).join('');
}
