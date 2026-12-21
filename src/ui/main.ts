// Page entry: wires controls to state, runs the engine and renders.
import './fonts.css';
import { installDatePicker } from './datePicker';
import * as echarts from 'echarts';
import * as E from '../engine';
import { esc, fmtDate, fmtMoneyExact, goalName, rulesAsOf } from './format';
import { fillFields, readField, refreshShown, renderFields, sliderText } from './inputs';
import { homeClick, homeToggle, renderHomeReadouts } from './homes';
import { spendingHtml, spendingYears } from './spending';
import { careerClick, renderCareerReadouts } from './career';
import { childClick } from './children';
import { thingClick } from './things';
import { initScenarioBar, renderScenarioBar, sayInBar, showPlan } from './scenarioBar';
import { decorateForm, goToChange, lockedControl, scenarioFormClick } from './scenarioForm';
import { changeLines, kpiDeltas } from './scenarioText';
import { BASE, MAX_COMPARE, applyScenario, withBaseline, changeCount, findScenario, planName, promoteScenario, toggleCompare } from './scenarios';
import { dashSwatch, solidSwatch } from './charts/dashes';
import { S, newItemId, activeName, canUndo, editBaseline, inScenario, inputsFrom, loadIntoBaseline, reapply, resetInputs, save, saveListeners, savedPart, undo, undoWhat, view, pushHistory } from './state';
import { backupName, backupText, mergeTrack, parseBackup } from './backup';
import { readXlsx } from './xlsx';
import { looksLikeSnapshot, parseSnapshot } from './kontoro';
import { initKontoro, openKontoro } from './kontoroDialog';
import { readHomeLink } from './homeLink';
import { csvName, tableCsv } from './csv';
import { findInputs, type Found } from './sheetImport';
import { COUNTRY_OPTIONS, FIELDS, FIELD_BY_KEY, countriesLivedIn, fieldError, wrapperShort } from './schema';
import { renderSummary, setHeadline, type McView } from './summary';
import { renderStaticPanels, renderTable } from './panels';
import { circled, eventText, lineEvents, netWorthKeys, renderNetWorth } from './charts/netWorth';
import { redrawGrips, setEventGrips } from './charts/eventDrag';
import { edgeDay, moveEdges, moveEvent, movesByAge, nudgeEvent, type Edge, type Moved } from './eventMove';
import { incomeUseKeys, renderIncomeUse } from './charts/incomeUse';
import { fanCaption, fanCompareNote, fanKeys, renderFan } from './charts/fan';
import { SK, renderSankey, sankeyYears } from './charts/sankey';
import { renderTaxes, taxKeys, taxLine, wealthCapNote } from './charts/taxes';
import { HS, housingKeys, housingLine, renderHousing } from './charts/housing';
import { renderTornado, tornadoKeys } from './charts/tornado';
import { sensitivity } from './sensitivity';
import { assignSlots, rerunFrom, sideBySide, type DiffRow, type SidePlan } from './compare';
import { insightText, insights, type Insight } from './insights';
import { summaryHtml, summaryRows } from './printSummary';
import { waterfall } from './waterfall';
import { earliestStop, guardrailLine } from './stopWork';
import { chartPng, pngName } from './png';
import { editTarget, eventInfo, partnerStepAt, stepAt } from './eventInfo';
import { renderWaterfall, waterfallKeys } from './charts/waterfall';
import { McRunner } from './mc';
import { Cloud, claudeUse, type CloudStatus } from './cloud';
import { openAccount, wireAccount } from './accountDialog';
import { renderCheckInForm, renderTrack, trackChange, trackClick } from './trackPanel';
import { renderToday } from './today';
import { Z, pointYear, rangeFromIndices, renderZoomBar, renderZoomNotes, saveRange, zoomControl } from './zoom';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let c1: echarts.ECharts, c2: echarts.ECharts, c3: echarts.ECharts, c4: echarts.ECharts, c5: echarts.ECharts, c6: echarts.ECharts, c7: echarts.ECharts, c8: echarts.ECharts, c9: echarts.ECharts;
function initCharts(): void {
  c1 = echarts.init(byId('chart1')); c2 = echarts.init(byId('chart2')); c3 = echarts.init(byId('chart3')); c4 = echarts.init(byId('chart4')); c5 = echarts.init(byId('chart5')); c6 = echarts.init(byId('chart6')); c7 = echarts.init(byId('chart7')); c8 = echarts.init(byId('chart8')); c9 = echarts.init(byId('chart9'));
  c1.on('datazoom', onChartZoom);
  c1.on('finished', redrawGrips);
  c1.on('click', (p: { componentType?: string; dataIndex?: number }) => { if (p.componentType === 'markLine' && p.dataIndex !== undefined && lineEvents[p.dataIndex]) openEvents(lineEvents[p.dataIndex]); });
  const ro = new ResizeObserver(() => { c1.resize(); c2.resize(); c3.resize(); c4.resize(); c5.resize(); c6.resize(); c7.resize(); c8.resize(); c9.resize(); });
  ['chart1', 'chart2', 'chart3', 'chart4', 'chart5', 'chart6', 'chart7', 'chart8', 'chart9'].forEach(id => ro.observe(byId(id)));
  // a "Save as PNG" button at the foot of each chart's card
  ['chart1', 'chart2', 'chart3', 'chart4', 'chart5', 'chart6', 'chart7', 'chart8', 'chart9'].forEach(id => {
    const card = byId(id).closest('.card');
    if (!card || card.querySelector(`[data-png="${id}"]`)) return;
    const p = document.createElement('p');
    p.className = 'pngrow';
    p.innerHTML = `<button type="button" class="btn small" data-png="${id}">Save chart as PNG</button> <span class="pngmsg" aria-live="polite"></span>`;
    // the Plan vs. reality chart sits in its own figure inside the card: keep the button next to it;
    // net worth's goes right under the chart, above the side-by-side table
    if (id === 'chart1') byId('chart1').closest('.fig')!.after(p); else (id === 'chart4' ? byId('fig4') : card).append(p);
  });
}
const chartOf: Record<string, () => echarts.ECharts> = { chart1: () => c1, chart2: () => c2, chart3: () => c3, chart4: () => c4, chart5: () => c5, chart6: () => c6, chart7: () => c7, chart8: () => c8, chart9: () => c9 };
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-png]');
  if (!b) return;
  const id = b.dataset.png!, card = b.closest('.card'), msg = b.parentElement!.querySelector<HTMLElement>('.pngmsg')!;
  const title = card?.querySelector('h2')?.textContent?.trim() || 'Chart';
  const today = new Date().toISOString().slice(0, 10);
  const footer = `Future money, ${fmtDate(today)}${S.scen.list.length ? `, plan: ${activeName()}` : ''}. Amounts in ${S.cur === 'EUR' ? '€' : 'DKK'}, ${S.real ? "today's money" : 'nominal'}.`;
  chartPng(chartOf[id](), title, footer)
    .then(blob => saveFile(pngName(title, today), blob, 'image/png', m => { msg.textContent = m; }))
    .catch(() => { msg.textContent = 'Could not draw the image.'; });
});

// ---- Monte Carlo: runs in a worker after each change; the deterministic view never waits for it ----
let mc: E.McSummary | null = null;
let mcKey = '';      // inputs the current summary belongs to
let pendingKey = ''; // inputs of the latest request
let last: { res: E.RunResult; ms: E.Milestones } | null = null;
/** In a scenario, the baseline's deterministic run, for the KPI comparison. */
let baseLast: { res: E.RunResult; ms: E.Milestones } | null = null;
// announced once when a run starts and when it ends; the percentage is shown, not read out
const status = (t: string) => { if (byId('mcStatus').textContent !== t) byId('mcStatus').textContent = t; byId('mcProg').textContent = ''; };
const runner = new McRunner({
  progress: (done, runs) => { const t = `Simulating ${runs.toLocaleString('da-DK')} markets…`; if (byId('mcStatus').textContent !== t) byId('mcStatus').textContent = t; byId('mcProg').textContent = `${Math.round(done / runs * 100)}%`; },
  done: (summary, ms, where) => {
    mc = summary; mcKey = pendingKey;
    mcCache.delete(mcKey); mcCache.set(mcKey, { summary, alt: null }); trimCache();
    status(''); void ms; void where; mcAlt = null;
    renderMc();
    queueBg();
  },
  alt: p => { mcAlt = p; const c = mcCache.get(mcKey); if (c) c.alt = p; renderMc(); },
});
let mcAlt: number | null = null; // the chance the money lasts with the other spending rule
/** Simulated markets of recent inputs (by their JSON), so switching between plans shows them at once. */
const mcCache = new Map<string, { summary: E.McSummary; alt: number | null }>();
const MC_CACHE = 12;
/**
 * The other plans' markets, simulated one at a time in the background once the plan shown is done: the
 * baseline (for the KPI comparison) and the plans compared. Any change to the plan shown stops it first.
 */
let bgKey = '';
const bgRunner = new McRunner({
  progress: () => { /* quiet: the plan shown's progress is the one reported */ },
  done: summary => { mcCache.set(bgKey, { summary, alt: null }); trimCache(); bgKey = ''; if (last) renderMc(); queueBg(); },
});
function trimCache(): void { while (mcCache.size > MC_CACHE) mcCache.delete(mcCache.keys().next().value!); }
/** Inputs of the plans whose markets the page shows besides the plan shown, most useful first. */
function bgWanted(): E.Inputs[] {
  const out: E.Inputs[] = inScenario() ? [S.base] : [];
  for (const id of S.scen.compare) if (id !== S.scen.active && (id === BASE || findScenario(S.scen, id))) out.push(inputsOf(id));
  if (cmpCache) out.push(cmpCache.res.inputs);
  return out;
}
function queueBg(): void {
  if (bgKey || mcKey !== pendingKey) return; // one at a time, and the plan shown first
  const next = bgWanted().find(I => !mcCache.has(keyOf(I)));
  if (!next) return;
  bgKey = keyOf(next);
  bgRunner.request(next);
}
/** The same text for the same inputs whatever the order of their keys (undo and loading reorder them). */
const keyOf = (x: unknown): string => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));

function renderMc(): void {
  if (!last) return;
  const v = view(), stale = mcKey !== pendingKey;
  const mcv: McView = { summary: mc, stale };
  const baseMc = baseLast ? mcCache.get(keyOf(S.base)) : undefined;
  const chance = baseMc && mc && !stale ? { cur: mc.pLasts, base: baseMc.summary.pLasts } : null;
  renderSummary(last.res, last.ms, v, mcv, stopFor(), baseLast ? kpiDeltas(last, baseLast, S.real, d => v.money(d), chance) : undefined, { id: `${S.scen.active}|${S.real}`, inputs: keyOf(last.res.inputs) });
  // phone bar: the verdict's figure once the markets are in, else net worth at retirement
  const k = byId('kpis').querySelectorAll('.kpi'), pick = mc && !stale ? k[1] : k[0];
  byId('pbFig').textContent = pick?.querySelector('b')?.textContent ?? '';
  byId('pbSub').textContent = (inScenario() ? `${activeName()}: ` : '') + (pick?.querySelector('span')?.textContent ?? '');
  (byId('undo') as HTMLButtonElement).disabled = !canUndo();
  const uw = undoWhat();
  byId('undo').title = uw ? `Undo ${uw}` : 'Nothing to undo';
  byId('undo').setAttribute('aria-label', uw ? `Undo ${uw}` : 'Undo');
  byId('fig3').classList.toggle('stale', stale);
  if (mc) {
    // compared plans whose markets are done: their medians, in their line patterns
    const others = comparedPlans().map(p => ({ name: p.name, k: p.k, mc: mcCache.get(keyOf(p.inputs))?.summary })).filter((o): o is { name: string; k: number; mc: E.McSummary } => !!o.mc);
    const on = others.length ? (S.scen.list.length ? activeName() : 'This plan') : '';
    byId('keys3').innerHTML = fanKeys(on) + others.map(o => `<span class="dashkey">${dashSwatch(o.k)}Median, ${esc(o.name)}</span>`).join('');
    byId('c3cap').textContent = fanCaption(S.inp, E.MC_RUNS) + (others.length ? ` ${fanCompareNote}` : '');
    byId('chart3').setAttribute('aria-label', `Fan chart of total net worth by age: 10th, 25th, 50th, 75th and 90th percentile of simulated markets${on ? ` for ${on}, with the median of ${others.map(o => o.name).join(', ')}` : ''}`);
    renderFan(c3, mc, S.inp, v, others);
  }
  { const g = mc && !stale ? guardrailLine(S.inp, mc, mcAlt) : null, el = byId('mcSpend'); el.hidden = !g; el.textContent = g ?? ''; }
  if (S.inp.homes.length) byId('c7cap').innerHTML = housingLine(S.inp, last.res, v, stale ? null : mc);
  renderTable(last.res, v, stale ? null : mc);
  // the side-by-side chance column fills in as each plan's markets are done
  renderSide(last.res, comparedPlans(), v);
}

/** The footer's rules line: which year's amounts, and the pending ASK caps when Denmark is in the plan. */
function renderFootNote(): void {
  byId('rulesAsOf').textContent = rulesAsOf(+S.inp.startDate.slice(0, 4), E.rulesYearOf(S.inp.taxSystem)).text;
  byId('checkWith').textContent = countriesLivedIn(S.inp).has('dk') ? 'skat.dk' : 'your tax authority';
}
byId('buildInfo').textContent = `Version ${fmtDate(__BUILD__.date)}${__BUILD__.commit ? ` (${__BUILD__.commit})` : ''}`;
byId('footRules').onclick = () => { selectTab('tabA'); byId('tabA').scrollIntoView({ block: 'start' }); byId('tabA').focus(); };

/** The plan last drawn (from the start the one saved: opening the page ticks nothing), and whether the
 * user took the baseline off the chart (for this visit). */
let lastActive = S.scen.active, baseOff = false;

function update(): void {
  // entering a scenario: the baseline is drawn next to it, so the difference shows on the chart
  if (S.scen.active !== lastActive) {
    lastActive = S.scen.active;
    const next = withBaseline(S.scen, baseOff);
    if (next !== S.scen) { S.scen = next; save(); }
  }
  refreshShown();
  const res = E.run(S.inp, { points: true }), v = view();
  const ms = E.milestones(res, S.real);
  last = { res, ms };
  baseLast = inScenario() && changeCount(S.base, findScenario(S.scen, S.scen.active)!) > 0 ? (r => ({ res: r, ms: E.milestones(r, S.real) }))(E.run(S.base)) : null;
  renderScenarioBar();
  decorateForm();
  if (inScenario()) { taxSel.setAttribute('aria-disabled', 'true'); taxSel.setAttribute('aria-describedby', 'ctryNote'); } else { taxSel.removeAttribute('aria-disabled'); taxSel.removeAttribute('aria-describedby'); }
  byId('ctryNote').hidden = !inScenario();
  renderFootNote();
  const key = keyOf(S.inp);
  // the "Moved" note stays until the inputs change some other way
  if (movedKey && key !== movedKey) { movedKey = ''; byId('evMoved').hidden = true; }
  if (key !== pendingKey) {
    pendingKey = key;
    const hit = mcCache.get(key);
    if (hit) { runner.cancel(); mc = hit.summary; mcKey = key; mcAlt = hit.alt; status(''); }
    else if (key !== mcKey) { bgRunner.cancel(); bgKey = ''; status(`Simulating ${E.MC_RUNS.toLocaleString('da-DK')} markets…`); runner.request(S.inp); }
  }
  queueBg();
  renderZoomBar(...planYears(res)); renderZoomNotes();
  const plans = comparedPlans(), evAlt = eventCompare(res);
  const cmp = [...plans.map(p => ({ name: p.name, res: p.res, k: p.k })), ...(evAlt ? [{ ...evAlt, event: true }] : [])];
  renderCmpWith();
  byId('keys1').innerHTML = netWorthKeys(wrapperShort(S.inp), cmp.length ? `${S.scen.list.length ? activeName() : 'This plan'} (total)` : 'Total', S.inp.things.length > 0) + cmp.map(c => `<span class="dashkey">${'event' in c ? solidSwatch(26, true) : dashSwatch(c.k)}${esc(c.name)}</span>`).join('');
  byId('c1cap').textContent = `Stacked by where the money sits. Home equity is value minus mortgage and bank loan.${S.inp.things.length ? ' Things you own count at their value, never as money to spend.' : ''}${v.real ? " In today's money: home values and investments grow only by what they earn above inflation." : ''}`;
  renderNetWorth(c1, res, ms, v, wrapperShort(S.inp), cmp, S.scen.list.length ? activeName() : 'This plan');
  setEventGrips(c1, res, dragHandlers);
  byId('keys2').innerHTML = incomeUseKeys(res);
  renderIncomeUse(c2, res, v);
  renderSk(res, v);
  byId('keys6').innerHTML = taxKeys(res);
  byId('c6cap').innerHTML = taxLine(S.inp, v);
  { const n = wealthCapNote(res.years); byId('c6note').textContent = n; byId('c6note').hidden = !n; }
  renderTaxes(c6, res, v);
  renderHs(res, v);
  renderEvInfo();
  { const ok = byId('stopDone'); if (!ok.hidden && (ok.dataset.age ? +ok.dataset.age !== S.inp.retireAge : !S.inp.fillAsk)) ok.hidden = true; }
  scheduleSens();
  renderWf(res, v);
  renderHomeReadouts(res, v);
  { const rowOf = new Map(res.years.map(r => [r.year, r]));
    byId('spendSum').innerHTML = spendingHtml(spendingYears(res.years, S.inp), (x, y) => v.money(v.dispFlow(rowOf.get(y)!, x) * v.rate), S.inp.retireAge); }
  renderCareerReadouts();
  byId('keys3').innerHTML = fanKeys();
  byId('c3cap').textContent = fanCaption(S.inp, E.MC_RUNS);
  renderToday(S.inp, v);
  renderTrack(c4, v);
  renderMc();
}

// ---- compare: other plans (scenarios) and a saved plan (frozen), on the chart and side by side ----
let cmpId = '', cmpCache: { key: string; res: E.RunResult } | null = null;
/** Deterministic runs of plans compared, by their inputs, so redrawing does not re-run them. */
const planRuns = new Map<string, E.RunResult>();
function runOf(I: E.Inputs): E.RunResult {
  const k = keyOf(I);
  let r = planRuns.get(k);
  if (!r) { r = E.run(I, { points: true }); planRuns.set(k, r); if (planRuns.size > 10) planRuns.delete(planRuns.keys().next().value!); }
  return r;
}
/** `k`: the plan's line pattern, kept while other plans are ticked or unticked. */
interface CmpPlan { id: string; name: string; inputs: E.Inputs; res: E.RunResult; k: number; frozen?: boolean }
let slots = new Map<string, number>();
const inputsOf = (id: string): E.Inputs => (id === BASE ? S.base : applyScenario(S.base, findScenario(S.scen, id)));
/** The plans compared with the one shown: scenarios ticked under the chart, then the saved plan picked. */
function comparedPlans(): CmpPlan[] {
  const ids = S.scen.compare.filter(id => id !== S.scen.active && (id === BASE || findScenario(S.scen, id)));
  const P = S.track.plans;
  if (!P.some(p => p.id === cmpId)) cmpId = '';
  const p = P.find(x => x.id === cmpId);
  slots = assignSlots(slots, [...ids, ...(p ? ['saved:' + p.id] : [])]);
  const out: CmpPlan[] = ids.map(id => { const I = inputsOf(id); return { id, name: planName(S.scen, id), inputs: I, res: runOf(I), k: slots.get(id)! }; });
  if (p) {
    const key = p.id + S.inp.startDate;
    if (!cmpCache || cmpCache.key !== key) cmpCache = { key, res: rerunFrom(p.inputs, S.inp.startDate) };
    out.push({ id: 'saved', name: `${p.name} (saved)`, inputs: cmpCache.res.inputs, res: cmpCache.res, k: slots.get('saved:' + p.id)!, frozen: true });
  }
  return out;
}
/** The "Compare with" row: the other plans as tick boxes, a saved plan, and the wide layout. */
function renderCmpWith(): void {
  const row = byId('cmpWith'), others = S.scen.list.length ? [BASE, ...S.scen.list.map(s => s.id)].filter(id => id !== S.scen.active) : [];
  const P = S.track.plans;
  row.hidden = !others.length && !P.length;
  const full = S.scen.compare.filter(c => c !== S.scen.active).length >= MAX_COMPARE - 1;
  const order = S.scen.compare.filter(id => id !== S.scen.active);
  const ticks = others.map(id => {
    const on = order.includes(id), off = !on && full;
    return `<label class="cmpck"><input type="checkbox" data-cmp="${esc(id)}"${on ? ' checked' : ''}${off ? ' aria-disabled="true" aria-describedby="cmpMsg"' : ''}>${on ? dashSwatch(slots.get(id) ?? 0) : ''}<span>${esc(planName(S.scen, id))}</span></label>`;
  }).join('');
  // the limit, said as soon as it is reached (the boxes left point to it)
  const msg = byId('cmpMsg'), limit = `Up to ${MAX_COMPARE - 1} plans with the one you're on: untick one to pick another.`;
  if (full && others.length > order.length && !msg.textContent) msg.textContent = limit;
  else if (!full && msg.textContent === limit) msg.textContent = '';
  const saved = P.length ? `<label class="cmpsel">A saved plan (frozen) <select id="cmpSel"><option value="">None</option>${P.map(p => `<option value="${esc(p.id)}"${p.id === cmpId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : '';
  row.innerHTML = `${others.length ? '<span class="cmplab">Compare with</span>' : ''}${ticks}${saved}`;
}
function renderSide(res: E.RunResult, plans: CmpPlan[], v: ReturnType<typeof view>): void {
  const box = byId('cmpTable');
  if (!plans.length) { box.innerHTML = ''; return; }
  // redrawn as each plan's markets come in: keep the focus on the button it was on
  const had = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : null;
  const refocus = had?.switch ? `[data-switch="${CSS.escape(had.switch)}"]` : had?.promote ? '[data-promote]' : '';
  const chance = (I: E.Inputs) => mcCache.get(keyOf(I))?.summary.pLasts ?? null;
  const act = S.scen.active, inScen = inScenario(), here = S.scen.list.length ? activeName() : 'This plan';
  // the baseline first, then the plan shown, then the others compared (the baseline only once).
  // `k`: the line pattern; -1 for the baseline when it is not drawn
  type Col = Omit<CmpPlan, 'k'> & { on?: boolean; k?: number };
  const cols: Col[] = [
    ...(inScen ? [{ id: BASE, name: planName(S.scen, BASE), inputs: S.base, res: runOf(S.base), k: plans.find(p => p.id === BASE)?.k ?? -1 }] : []),
    { id: act, name: here, inputs: S.inp, res, on: true },
    ...plans.filter(p => p.id !== BASE),
  ];
  const side: SidePlan[] = cols.map(c => ({ id: c.id, name: c.name, res: c.res, chance: chance(c.inputs), frozen: c.frozen }));
  const rows = sideBySide(side, S.inp.retireAge, S.real, d => v.money(d), true);
  const swatch = (c: Col) => (c.on ? solidSwatch(22) : c.k !== undefined && c.k >= 0 ? dashSwatch(c.k, 22) : '');
  const head = cols.map(c => `<th scope="col"${c.on ? ' class="on"' : ''}>${swatch(c)}${esc(c.name)}${c.on ? ' <span class="note">(you\'re on it)</span>' : ''}${c.k === -1 ? ' <span class="note">(not drawn)</span>' : ''}</th>`).join('');
  const cell = (x: (typeof rows)[number]['cells'][number], on: boolean) => `<td${on ? ' class="on"' : ''}${x.text === 'simulating…' ? ' aria-busy="true"' : ''}><b>${esc(x.text)}</b>${x.delta ? ` <span class="kd${x.delta.better === true ? ' pos' : x.delta.better === false ? ' loss' : ''}">${esc(x.delta.text).replace(/^([▲▼]) ?/, '<span aria-hidden="true">$1 </span>')}${x.delta.better === null ? '' : `<span class="sr"> (${x.delta.better ? 'better' : 'worse'})</span>`}</span>` : ''}</td>`;
  const sw = cols.filter(c => !c.on && !c.frozen).map(c => `<button type="button" class="btn small" data-switch="${esc(c.id)}">Switch to ${esc(c.name)}</button>`);
  const promote = inScen ? `<div class="promote"><button type="button" class="btn small" data-promote="${esc(act)}" aria-describedby="promoteWhy">Make ${esc(here)} the baseline</button>
    <p class="note" id="promoteWhy">Its changes become the baseline, and the current baseline is kept as a scenario. You can undo this.</p></div>` : '';
  box.innerHTML = `<h3 class="sub3">Side by side</h3><div class="tablewrap" tabindex="0" role="region" aria-label="Side by side, scrolls sideways"><table class="sidetab"><thead><tr><th scope="col"><span class="sr">Figure</span></th>${head}</tr></thead><tbody>${
    rows.map(r => `<tr><th scope="row">${esc(r.label)}</th>${r.cells.map((x, i) => cell(x, !!cols[i].on)).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="note">Differences are against ${esc(cols[0].name)}${S.real ? ", in today's money" : ''}; median markets. ▲ better, ▼ worse. The chance fills in as each plan's 1.000 markets are simulated, the plan you're on first.${plans.some(p => p.frozen) ? ' A saved plan is frozen: its inputs as saved, re-run from today.' : ''}</p>
    ${sw.length ? `<div class="btns">${sw.join('')}</div>` : ''}${promote}`;
  if (refocus) box.querySelector<HTMLElement>(refocus)?.focus();
}
byId('cmpWith').addEventListener('change', e => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'cmpSel') { cmpId = t.value; update(); byId('cmpSel').focus(); return; }
  const id = t.dataset.cmp;
  if (!id) return;
  if (t.getAttribute('aria-disabled') === 'true') { t.checked = false; byId('cmpMsg').textContent = `You can compare up to ${MAX_COMPARE - 1} plans with the one you're on. Untick one first.`; return; }
  const next = toggleCompare(S.scen, id);
  if (!next) return;
  byId('cmpMsg').textContent = '';
  if (id === BASE) baseOff = !next.compare.includes(BASE);
  S.scen = next; save(); update();
  byId('cmpWith').querySelector<HTMLElement>(`[data-cmp="${CSS.escape(id)}"]`)?.focus();
});
byId('wideBtn').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('#wideBtn');
  if (!b) return;
  const on = document.body.classList.toggle('wide');
  b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Show the inputs' : 'Wide charts';
  // redrawn at the new width: end labels placed before a resize stay where they were
  setTimeout(update, 50);
  if (on) byId('results').scrollIntoView({ block: 'start' });
});
byId('cmpTable').addEventListener('click', e => {
  const t = e.target as HTMLElement, sw = t.closest<HTMLElement>('[data-switch]'), pr = t.closest<HTMLElement>('[data-promote]');
  if (sw) { showPlan(sw.dataset.switch!); return; }
  if (pr) confirmPromote(pr.dataset.promote!);
});

/**
 * Making a scenario the baseline changes what every other plan is measured against, so it asks first: what becomes
 * the baseline (the scenario's changes, listed) and what happens to the current one. Cancel has the focus.
 */
function confirmPromote(id: string): void {
  const s = findScenario(S.scen, id);
  if (!s) return;
  const dlg = byId<HTMLDialogElement>('promoteDlg'), lines = changeLines(S.base, s, S.cur);
  byId('promoteTitle').textContent = `Make "${s.name}" the baseline?`;
  byId('promoteWhat').textContent = lines.length
    ? `${lines.length === 1 ? 'This change becomes' : `These ${lines.length} changes become`} part of the baseline:`
    : 'It changes nothing from the baseline yet, so the plan stays the same.';
  byId('promoteList').innerHTML = lines.slice(0, 12).map(l => `<li>${esc(l.text)}</li>`).join('') + (lines.length > 12 ? `<li>and ${lines.length - 12} more</li>` : '');
  byId('promoteList').hidden = !lines.length;
  byId('promoteAfter').textContent = 'The current baseline is kept as a scenario, so nothing is lost. Every other scenario keeps the same plan it has now. You can undo this.';
  byId('promoteOk').textContent = `Make it the baseline`;
  dlg.returnValue = '';
  dlg.onclose = () => {
    if (dlg.returnValue === 'apply') promote(id);
    else document.querySelector<HTMLElement>('#cmpTable [data-promote]')?.focus();
  };
  dlg.showModal();
  byId('promoteCancel').focus();
}

function promote(id: string): void {
  const name = activeName(), r = promoteScenario(S.base, S.scen, id);
  if (!r) return;
  pushHistory(`making "${name}" the baseline`, false);
  S.base = r.base; S.scen = r.st; reapply(); save();
  planChanged();
  sayInBar(`"${name}" is now the baseline, and you're on it. The old baseline is kept as the scenario "${planName(S.scen, id)}", and the other scenarios run the same plans as before.`, true);
  // the button is gone: the focus goes to the message's Undo (shown on the next frame)
  requestAnimationFrame(() => document.querySelector<HTMLElement>('#sbMsg [data-sb=undo]')?.focus());
}

// ---- how you get there: today to retirement (or to the end once retired) ----
function renderWf(res: E.RunResult, v: ReturnType<typeof view>): void {
  const ageNow = Math.ceil(res.years[0].age), to = S.inp.retireAge > ageNow ? S.inp.retireAge : S.inp.endAge;
  const steps = waterfall(res, v.real, to);
  byId('c9title').textContent = `How you get there: today to ${steps.at(-1)!.label.replace('Net worth at ', 'age ')}`;
  byId('c9cap').textContent = `Everything that comes in and goes out until then, added up${v.real ? " in today's money (each year's amounts at that year's prices)" : ', nominal'}. Pension payouts and loan repayments only move money between your own accounts, so they are left out.`;
  byId('keys9').innerHTML = waterfallKeys();
  renderWaterfall(c9, steps, v);
}

// ---- what moves the needle: ~15 extra runs, after the inputs settle ----
let sensTimer: ReturnType<typeof setTimeout> | null = null, sensKey = '', sens: ReturnType<typeof sensitivity> | null = null, ins: Insight[] = [];
let stopAge: number | null = null;
/** The earliest stop age when it belongs to the current inputs, else undefined (still working it out). */
const stopFor = () => (sensKey === JSON.stringify(S.inp) ? stopAge : undefined);
function scheduleSens(): void {
  const key = JSON.stringify(S.inp);
  if (key === sensKey && sens) { drawSens(); return; }
  if (sensTimer) clearTimeout(sensTimer);
  byId('c8cap').textContent = 'Working out which inputs matter most…';
  // 1.000 kr or 100 € a month, whichever the page shows
  sensTimer = setTimeout(() => { sens = sensitivity(S.inp); ins = insights(S.inp, S.cur === 'EUR' ? 100 * S.inp.eurDkk : 1000); stopAge = earliestStop(S.inp); sensKey = key; drawSens(); if (last) setHeadline(last.res, last.ms, stopAge, goalName(last.res.inputs, view())); }, 400);
}
function drawSens(): void {
  if (!sens) return;
  const v = view();
  byId('keys8').innerHTML = tornadoKeys();
  byId('c8cap').textContent = `Change in net worth at ${sens.age} (${v.money(sens.base)} in today's money in the plan) when one input moves and everything else stays: rates by 1 percentage point, living costs by 10%. Median markets; largest effect at the top.`;
  renderTornado(c8, sens.nudges, v);
  const I = S.inp;
  const stopLine = stopAge === null
    ? `<li>Even stopping work at ${I.retireAge}, the money does not last to ${I.endAge} in median markets: spend less, save more or work longer.</li>`
    : stopAge < I.retireAge
      ? `<li>You could stop working at <b>${stopAge}</b> instead of ${I.retireAge} and live from your savings, investment withdrawals and later pensions until ${I.endAge} (median markets). <button type="button" class="btn small" data-retire="${stopAge}">Stop working at ${stopAge}</button></li>`
      : stopAge > I.retireAge
        ? `<li>To have the money last to ${I.endAge}, work until <b>${stopAge}</b> (median markets). <button type="button" class="btn small" data-retire="${stopAge}">Stop working at ${stopAge}</button></li>`
        : `<li>${I.retireAge} is the earliest age you can stop working and still have the money last to ${I.endAge} (median markets).</li>`;
  byId('insights').innerHTML = stopLine + ins.map(x => `<li>${esc(insightText(x, d => v.money(d), d => fmtMoneyExact(d, S.cur, S.inp.eurDkk)))}${x.kind === 'ask' ? ' <button type="button" class="btn small" data-fillask="1">Do this in the plan</button>' : ''}</li>`).join('');
}

// ---- timeline events: click one to see what it does ----
let evOpen: string[] = []; // kind|name of the events shown
let evFrom: string | null = null; // data-ev of the key button that opened the panel, for focus (the key is redrawn)
const evButton = (k: string | null) => (k === null ? null : byId('ev1').querySelector<HTMLElement>(`[data-ev="${k}"]`));
const evId = (e: E.PlanEvent) => `${e.kind}|${e.name}`;
/** eventInfo re-runs the plan without the event: keep the answer while the plan and view stay the same. */
let evCache: { res: E.RunResult; real: boolean; id: string; info: ReturnType<typeof eventInfo> }[] = [];
function infoFor(res: E.RunResult, e: E.PlanEvent): ReturnType<typeof eventInfo> {
  const id = evId(e), hit = evCache.find(c => c.res === res && c.real === S.real && c.id === id);
  if (hit) return hit.info;
  const info = eventInfo(res, e, S.real);
  evCache = [...evCache.filter(c => c.res === res), { res, real: S.real, id, info }].slice(-8);
  return info;
}
/** With one event open, the plan without it is drawn on the net worth chart as the dashed line. */
function eventCompare(res: E.RunResult): { name: string; res: E.RunResult } | null {
  if (evOpen.length !== 1) return null;
  const e = res.events.find(x => evId(x) === evOpen[0]);
  const alt = e ? infoFor(res, e).alt : null;
  return alt ? { name: alt.label[0].toUpperCase() + alt.label.slice(1), res: alt.res } : null;
}
function renderEvInfo(): void {
  const box = byId('evInfo');
  const res = last?.res, evs = res ? evOpen.map(id => res.events.find(e => evId(e) === id)).filter((e): e is E.PlanEvent => !!e) : [];
  // the key buttons say which events the panel shows
  byId('ev1').querySelectorAll<HTMLElement>('[data-ev]').forEach(b => {
    const e = res?.events[+b.dataset.ev!];
    b.setAttribute('aria-expanded', String(!!e && evs.includes(e)));
  });
  if (!res || !evs.length) { box.hidden = true; box.innerHTML = ''; return; }
  const v = view();
  const amount = (a: { dkk: number; row: E.YearRow }) => `<b>${esc(Math.abs(a.dkk) < 20_000 * v.rate ? v.exact(v.basis(a.row, a.dkk)) : v.money(v.basis(a.row, a.dkk)))}</b>`;
  const diffCell = (r: DiffRow) => {
    if (r.a === null || r.b === null) return r.a === r.b ? 'same' : '–';
    const x = r.a - r.b;
    // reaching an age milestone later is worse; more money is better
    const good = r.kind === 'age' ? x < 0 : x >= 0;
    const text = r.kind === 'age' ? (x === 0 ? '' : `${Math.abs(x)} year${Math.abs(x) === 1 ? '' : 's'} ${x < 0 ? 'earlier' : 'later'}`) : (Math.abs(x) < 0.5 ? '' : `${x >= 0 ? '+' : '−'}${esc(v.money(Math.abs(x)))}`);
    return text ? `<span class="${good ? 'pos' : 'loss'}"><span aria-hidden="true">${good ? '▲' : '▼'}</span> <span class="nw">${text}</span></span>` : 'same';
  };
  const val = (x: number | null, kind: 'money' | 'age', na = '–') => (x === null ? na : kind === 'money' ? esc(v.money(x)) : String(x));
  const lasts = (x: number | null) => (x === null ? `to ${S.inp.endAge}` : `runs out at ${x}`);
  box.innerHTML = evs.map(e => {
    const info = infoFor(res, e), n = res.events.indexOf(e);
    const num = circled(n + 1); // the key numbers events in date order
    const facts = info.facts.map(fa => `<li>${esc(fa.text).replace(/\{(\d)\}/g, (_, i: string) => (fa.amounts[+i] ? amount(fa.amounts[+i]) : ''))}</li>`).join('');
    const cap = info.alt ? `Compared with ${esc(info.alt.label)}${S.real ? " (today's money)" : ''}` : '';
    const alt = info.alt ? `<div class="tblwrap"><table class="cmptab evtab"><caption class="evcmp">${cap}:</caption><thead><tr><th scope="col"><span class="sr">Figure</span></th><th scope="col">This plan</th><th scope="col">${esc(info.alt.label[0].toUpperCase() + info.alt.label.slice(1))}</th><th scope="col">Difference</th></tr></thead><tbody>
      ${info.alt.diff.map(r => `<tr><th scope="row">${esc(r.label)}</th><td>${val(r.a, r.kind, r.naA)}</td><td>${val(r.b, r.kind, r.naB)}</td><td>${diffCell(r)}</td></tr>`).join('')}
      <tr><th scope="row">Money lasts</th><td>${lasts(info.alt.lastsA)}</td><td>${lasts(info.alt.lastsB)}</td><td>${info.alt.lastsA === info.alt.lastsB ? 'same' : ''}</td></tr></tbody></table></div>` : '';
    const target = editTarget(res.inputs, e);
    const edit = target ? `<button type="button" class="btn small" data-edit="${target}">Edit this</button>` : '';
    return `<section class="evcard" aria-label="${esc(eventText(e))}"><h3><span class="evnum">${num}</span> ${esc(eventText(e))} <span class="evwhen">${fmtDate(e.date)}, age ${Math.floor(e.age)}</span></h3><ul>${facts}</ul>${alt}${moveRows(res, e, n)}${edit ? `<p class="evedit">${edit}</p>` : ''}</section>`;
  }).join('') + `<div class="evnav">${evs.length === 1 ? (() => {
    const n = res.events.indexOf(evs[0]), N = res.events.length;
    return `<button type="button" class="btn small" data-evstep="${n - 1}"${n === 0 ? ' disabled' : ''}>‹ Previous event</button><button type="button" class="btn small" data-evstep="${n + 1}"${n === N - 1 ? ' disabled' : ''}>Next event ›</button>`;
  })() : ''}<button type="button" class="btn small" id="evClose">Close</button></div>`;
  box.hidden = false;
}
// ---- moving events: drag a handle on the chart, or the Move buttons in the event panel ----
/** Applies a move: one Undo step, and a note saying where the event went. */
function applyMove(e: E.PlanEvent, m: Moved): void {
  pushHistory(`moving ${eventText(e)}`);
  S.inp = inputsFrom(m.inputs);
  save(); fillFields(); update();
  const note = byId('evMoved');
  note.innerHTML = `${esc(eventText(e))} moved to ${esc(m.where)}. <button type="button" class="btn small" data-evundo>Undo</button>`;
  note.hidden = false;
  movedKey = keyOf(S.inp);
}
let movedKey = '';
byId('evMoved').addEventListener('click', e => {
  if (!(e.target as HTMLElement).closest('[data-evundo]')) return;
  byId('undo').click();
  byId('ev1').querySelector<HTMLElement>('.evbtn')?.focus();
});
const dragHandlers = {
  preview: (k: number, edge: Edge, iso: string) => {
    const e = last?.res.events[k], m = e ? moveEvent(last!.res.inputs, e, edge, E.dayOf(iso)) : null;
    return m ? { days: m.days, text: m.text } : null;
  },
  commit: (k: number, edge: Edge, iso: string): boolean => {
    const e = last?.res.events[k], m = e ? moveEvent(last!.res.inputs, e, edge, E.dayOf(iso)) : null;
    if (!e || !m || m.day === edgeDay(last!.res.inputs, e, edge)) return false;
    applyMove(e, m);
    return true;
  },
  open: (k: number) => openEvents([k], evButton(String(k))),
};
/** The Move buttons of an event: by months and years, or years for an age; a break moves whole or changes length. */
function moveRows(res: E.RunResult, e: E.PlanEvent, k: number): string {
  const edges = moveEdges(res.inputs, e);
  if (!edges.length) return '';
  const btn = (edge: Edge, months: number, text: string, label: string) => {
    const m = nudgeEvent(res.inputs, e, edge, months), off = !m || m.day === edgeDay(res.inputs, e, edge);
    return `<button type="button" class="btn small" data-nudge="${k}|${edge}|${months}" aria-label="${esc(label)}"${off ? ' disabled' : ''}>${text}</button>`;
  };
  const what = eventText(e);
  const row = (edge: Edge, title: string) => `<div class="evmove" role="group" aria-label="${esc(title)}"><span>${title}</span>`
    + (movesByAge(e) ? btn(edge, -12, '‹ 1 year earlier', `${what} 1 year earlier`) + btn(edge, 12, '1 year later ›', `${what} 1 year later`)
      : btn(edge, -12, '‹ 1 year', `${what} 1 year earlier`) + btn(edge, -1, '‹ 1 month', `${what} 1 month earlier`) + btn(edge, 1, '1 month ›', `${what} 1 month later`) + btn(edge, 12, '1 year ›', `${what} 1 year later`)) + '</div>';
  if (e.kind === 'break' || e.kind === 'pbreak') {
    const c = e.kind === 'break' ? res.inputs.career[stepAt(res.inputs, e)] : res.inputs.partnerCareer[partnerStepAt(res.inputs, e)];
    return row('span', `Move the break (${c ? `${fmtDate(c.from)} to ${fmtDate(c.to)}` : fmtDate(e.date)})`) + `<div class="evmove" role="group" aria-label="Length of the break"><span>Length</span>${btn('to', -1, '1 month shorter', `${what} 1 month shorter`)}${btn('to', 1, '1 month longer', `${what} 1 month longer`)}</div>`;
  }
  return row('at', `Move (now ${fmtDate(e.date)})`);
}
function openEvents(ks: number[], from: HTMLElement | null = null): void {
  if (!last) return;
  const ids = ks.map(k => last!.res.events[k]).filter(Boolean).map(evId);
  // clicking the event that is already open closes it
  if (ids.length && ids.every(id => evOpen.includes(id)) && evOpen.length === ids.length) { closeEvents(); return; }
  evOpen = ids; evFrom = from?.dataset.ev ?? null;
  update();
  if (from) evButton(evFrom)?.focus();
  byId('evInfo').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function closeEvents(): void {
  const wasOpen = evOpen.length > 0;
  evOpen = []; update();
  if (wasOpen) evButton(evFrom)?.focus();
  evFrom = null;
}
byId('ev1').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ev]'); if (b) openEvents([+b.dataset.ev!], b); });
byId('evInfo').addEventListener('click', e => {
  const t = e.target as HTMLElement;
  if (t.id === 'evClose') { closeEvents(); return; }
  const step = t.closest<HTMLElement>('[data-evstep]');
  if (step) {
    // keep keyboard focus on the same arrow in the redrawn panel (or the other one at the ends)
    const k = +step.dataset.evstep!, fwd = step.textContent!.startsWith('Next');
    openEvents([k], evButton(String(k)));
    const [a, b] = [...byId('evInfo').querySelectorAll<HTMLButtonElement>('[data-evstep]')];
    const want = fwd ? b : a, other = fwd ? a : b;
    (want && !want.disabled ? want : other)?.focus();
    return;
  }
  const nb = t.closest<HTMLButtonElement>('[data-nudge]');
  if (nb && last) {
    const [k, edge, months] = nb.dataset.nudge!.split('|'), e = last.res.events[+k];
    const m = e ? nudgeEvent(last.res.inputs, e, edge as Edge, +months) : null;
    if (e && m) applyMove(e, m);
    // the panel is redrawn: keep focus on the same button (the event's number may have changed)
    const again = [...byId('evInfo').querySelectorAll<HTMLButtonElement>('[data-nudge]')].find(b => b.dataset.nudge!.endsWith(`|${edge}|${months}`));
    (again && !again.disabled ? again : byId('evInfo').querySelector<HTMLButtonElement>('[data-nudge]:not([disabled])'))?.focus();
    return;
  }
  const ed = t.closest<HTMLElement>('[data-edit]');
  if (ed) {
    const el = byId(ed.dataset.edit!);
    if (!el) return;
    // open the form section and any closed part of a card around it
    for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (el.matches('input, select') ? el : el.querySelector<HTMLElement>('input, select'))?.focus({ preventScroll: true });
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !evOpen.length) return;
  const t = e.target as HTMLElement;
  if (t.closest('#evInfo, #ev1') || t === document.body) closeEvents();
});
byId('insights').addEventListener('click', e => {
  if ((e.target as HTMLElement).closest('[data-fillask]')) {
    pushHistory('filling the ASK from the investment account');
    S.inp = { ...S.inp, fillAsk: true }; save(); fillFields(); update();
    const ok = byId('stopDone');
    ok.textContent = 'The plan now moves the investment account into the ASK as it has room (Savings & investing). Undo takes it back.';
    delete ok.dataset.age; ok.hidden = false; ok.focus();
    return;
  }
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-retire]');
  if (!b) return;
  const was = S.inp.retireAge, age = +b.dataset.retire!;
  pushHistory('stopping work earlier');
  S.inp = { ...S.inp, retireAge: age }; save(); fillFields(); update();
  // say what changed where the button was, and how to go back
  const ok = byId('stopDone');
  ok.textContent = `Stop-working age set to ${age} (it was ${was}). Undo brings back ${was}.`;
  ok.dataset.age = String(age); ok.hidden = false; ok.focus();
});

// ---- housing: one home at a time ----
function renderHs(res: E.RunResult, v: ReturnType<typeof view>): void {
  const H = S.inp.homes;
  byId('hsCard').hidden = !H.length;
  if (!H.length) return;
  if (HS.i >= H.length) HS.i = 0;
  byId('hsPick').hidden = H.length < 2;
  byId('hsSel').innerHTML = H.map((h, i) => `<option value="${i}"${i === HS.i ? ' selected' : ''}>${esc(h.name)}</option>`).join('');
  byId('keys7').innerHTML = housingKeys(S.inp);
  byId('c7cap').innerHTML = housingLine(S.inp, res, v, mc && mcKey === pendingKey ? mc : null);
  renderHousing(c7, res, v);
}
byId('hsSel').addEventListener('change', e => { HS.i = +(e.target as HTMLSelectElement).value; if (last) renderHs(last.res, view()); });

// ---- one year's flows ----
function renderSk(res: E.RunResult, v: ReturnType<typeof view>): void {
  const s = sankeyYears(res), el = byId<HTMLInputElement>('skYear');
  el.min = String(s.first); el.max = String(s.last); el.value = String(s.year);
  byId('skOut').textContent = renderSankey(c5, res, v);
}
byId('skYear').addEventListener('input', e => {
  SK.year = +(e.target as HTMLInputElement).value;
  if (last) renderSk(last.res, view());
});

// ---- zoom: one range of years for the timeline charts ----
function planYears(res: E.RunResult): [number, number, number | null] {
  const ret = res.events.find(e => e.kind === 'retire');
  return [res.years[0].year, res.years[res.years.length - 1].year, ret ? +ret.date.slice(0, 4) : null];
}
const zoomTo = (t: HTMLElement) => {
  if (!last) return;
  const r = zoomControl(t, ...planYears(last.res));
  if (r === undefined) return;
  Z.r = r; saveRange(); update();
};
byId('zoombar').addEventListener('click', e => zoomTo(e.target as HTMLElement));
byId('zoombar').addEventListener('change', e => zoomTo(e.target as HTMLElement));
document.querySelectorAll('[data-zn]').forEach(n => n.addEventListener('click', e => zoomTo(e.target as HTMLElement)));
byId('panelT').addEventListener('click', e => {
  if ((e.target as HTMLElement).closest('[data-csv]') && last) { const r = last.res; void saveFile(csvName(new Date().toISOString().slice(0, 10)), '\uFEFF' + tableCsv(r, view()), 'text/csv', m => { byId('csvMsg').textContent = m; }); return; }
  zoomTo(e.target as HTMLElement);
});
let zoomTimer: ReturnType<typeof setTimeout> | null = null;
function onChartZoom(): void {
  if (!last) return;
  const dz = (c1.getOption() as { dataZoom?: { startValue?: number; endValue?: number }[] }).dataZoom?.[0];
  if (!dz || dz.startValue === undefined || dz.endValue === undefined) return;
  const r = rangeFromIndices(last.res.points.map(pointYear), dz.startValue, dz.endValue, true);
  if (JSON.stringify(r) === JSON.stringify(Z.r)) return;
  Z.r = r; saveRange();
  if (zoomTimer) clearTimeout(zoomTimer);
  zoomTimer = setTimeout(update, 250);
}

// ---- wiring ----
const taxSel = byId<HTMLSelectElement>('taxSystem');
taxSel.innerHTML = COUNTRY_OPTIONS().map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('');
taxSel.value = S.inp.taxSystem;
taxSel.addEventListener('change', () => {
  if (inScenario()) { taxSel.value = S.inp.taxSystem; sayInBar('The country you live in today is the same in every scenario. Change it in the baseline, or add a move abroad to this scenario.'); return; }
  pushHistory('the change of country'); S.inp.taxSystem = taxSel.value as E.TaxSystemId; save(); update(); });
const planChanged = () => { taxSel.value = S.inp.taxSystem; fillFields(); update(); };
initScenarioBar(planChanged, goToChange);

// the switches in the header and their copies in the compact strip at the top
const setSeg = () => {
  for (const k of ['', '2']) {
    byId('curEUR' + k).setAttribute('aria-pressed', String(S.cur === 'EUR')); byId('curDKK' + k).setAttribute('aria-pressed', String(S.cur === 'DKK'));
    byId('basisReal' + k).setAttribute('aria-pressed', String(S.real)); byId('basisNom' + k).setAttribute('aria-pressed', String(!S.real));
  }
};
for (const k of ['', '2']) {
  byId('curEUR' + k).onclick = () => { S.cur = 'EUR'; setSeg(); fillFields(); renderCheckInForm(); save(); update(); };
  byId('curDKK' + k).onclick = () => { S.cur = 'DKK'; setSeg(); fillFields(); renderCheckInForm(); save(); update(); };
  byId('basisReal' + k).onclick = () => { S.real = true; setSeg(); save(); update(); };
  byId('basisNom' + k).onclick = () => { S.real = false; setSeg(); save(); update(); };
}
installDatePicker();
// the compact strip shows once the key figures have scrolled out of view
{
  const mini = byId('mini'), kpis = byId('kpis');
  const show = (on: boolean) => {
    if (mini.hidden === !on) return;
    mini.hidden = !on;
    document.documentElement.style.setProperty('--minih', on ? `${mini.offsetHeight}px` : '0px');
  };
  if (typeof IntersectionObserver === 'function') new IntersectionObserver(([e]) => show(!e.isIntersecting && e.boundingClientRect.top < 0)).observe(kpis);
  window.addEventListener('resize', () => { if (!mini.hidden) document.documentElement.style.setProperty('--minih', `${mini.offsetHeight}px`); });
}
byId('fields').addEventListener('change', e => {
  const t = e.target as HTMLInputElement | HTMLSelectElement | null;
  if (t && lockedControl(t)) { fillFields(); update(); return; }
  if (t?.id && /^(f_|h\d+_|c\d+_|pc\d+_|t\d+_|k\d+$)/.test(t.id) && readField(t)) { update(); keepFocusAfter(t); }
});
/**
 * Tab out of an input put back to the baseline's: the "Baseline ↺" chip it was moving to is gone, so
 * the focus would fall to the page. It goes on to the next control in the form instead.
 */
function keepFocusAfter(from: HTMLElement): void {
  setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const all = [...byId('fields').querySelectorAll<HTMLElement>('input, select, button, summary, [tabindex="0"]')].filter(e => e.offsetParent !== null && !(e as HTMLButtonElement).disabled);
    const i = all.indexOf(from);
    (i >= 0 ? all[i + 1] ?? from : from).focus();
  }, 0);
}
byId('fields').addEventListener('click', e => { const t = e.target as HTMLElement; if (lockedControl(t) && (t as HTMLInputElement).type === 'checkbox') { e.preventDefault(); return; } if (scenarioFormClick(t)) return; if (homeClick(t) || careerClick(t) || childClick(t) || thingClick(t)) update(); });
// a slider says what it is set to while it moves; the plan recalculates when it is let go
byId('fields').addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.type === 'range' && t.id) sliderText(t.id, +t.value / 100); });
byId('fields').addEventListener('toggle', e => homeToggle(e.target as HTMLElement), true);
byId('undo').onclick = () => { if (undo()) { taxSel.value = S.inp.taxSystem; fillFields(); save(); update(); } };
byId('reset').onclick = () => { resetInputs(); taxSel.value = S.inp.taxSystem; fillFields(); save(); update(); };
byId('trackCard').addEventListener('click', e => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-tr="loadplan"]')) pushHistory('loading a saved plan');
  if (trackClick(t, last?.res ?? null, () => { taxSel.value = S.inp.taxSystem; fillFields(); })) update();
});
byId('trackCard').addEventListener('change', e => { if (trackChange(e.target as HTMLElement) && last) renderTrack(c4, view()); });
const tabs: [string, string][] = [['tabT', 'panelT'], ['tabC', 'panelC'], ['tabA', 'panelA']];
const selectTab = (t: string) => tabs.forEach(([t2, p2]) => {
  const on = t2 === t;
  byId(t2).setAttribute('aria-selected', String(on)); byId(t2).tabIndex = on ? 0 : -1; byId(p2).hidden = !on;
});
tabs.forEach(([t], k) => {
  byId(t).onclick = () => selectTab(t);
  // arrow keys, Home and End move between the tabs
  byId(t).addEventListener('keydown', e => {
    const n = tabs.length, to = e.key === 'ArrowRight' ? (k + 1) % n : e.key === 'ArrowLeft' ? (k + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); selectTab(tabs[to][0]); byId(tabs[to][0]).focus();
  });
});
new MutationObserver(() => update()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => update()); } catch { /* old browsers */ }

// ---- first visit: point at the inputs that matter most, until the first change ----
const firstRun = byId('firstRun');
const SEEN = 'nw-proj-seen';
const seen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return false; } };
// on a phone the form comes after the results, so the results say it too
const firstRunM = byId('firstRunM');
const markSeen = () => { firstRun.hidden = firstRunM.hidden = true; try { localStorage.setItem(SEEN, '1'); } catch { /* blocked */ } };
firstRun.hidden = firstRunM.hidden = S.savedAt > 0 || seen();
saveListeners.add(markSeen);
byId('firstRunOk').onclick = markSeen;

// ---- save status and the cloud copy ----
const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function showSave(st: CloudStatus): void {
  // one short line; the longer explanation is in the tooltip. A Claude account's email is never shown; the site's
  // own account shows its email in the account dialog.
  const site = st.via === 'site';
  const where = site ? `your account${st.email ? ` (${st.email})` : ''}` : 'your Claude account';
  const text: Record<CloudStatus['state'], [string, string]> = {
    local: ['Saved in this browser', 'Your inputs stay in this browser; this page sends them nowhere. Opened in Claude while signed in, it also keeps a private copy in your account.'],
    connecting: ['Saved in this browser', 'Looking for your account to keep a copy there.'],
    synced: [`Saved to your account${st.at ? `, ${fmtTime(st.at)}` : ''}`, site ? `A copy in ${where}, and one in this browser. It opens on any device you sign in on.` : 'A private copy in your Claude account, and one in this browser. Only you can see them.'],
    saving: ['Saving to your account…', `Saving a copy in ${where}.`],
    error: ['Saved in this browser only', 'Could not reach your account just now; it will try again on your next change.'],
    signedOut: ['Saved in this browser only', site ? 'Sign up or sign in with your email to keep your plan in an account and open it on other devices.' : 'Sign in to Claude to keep a private copy in your account.'],
  };
  const [t, tip] = text[st.state];
  byId('saveNote').dataset.s = st.state;
  byId('saveNote').title = tip;
  byId('saveText').textContent = t;
  // the site's accounts: sign up when signed out, the account otherwise
  const b = byId<HTMLButtonElement>('acctBtn');
  b.hidden = !site || st.state === 'connecting';
  b.textContent = st.email ? 'Account' : 'Sign up to save it to an account';
}
const cloud = new Cloud(showSave, () => {
  taxSel.value = S.inp.taxSystem; setSeg(); fillFields(); renderCheckInForm(); update();
});
wireAccount(cloud);
byId('acctBtn').onclick = () => openAccount(cloud);

// ---- export and import: everything saved, as one file ----
interface Downloads { save(r: { filename: string; data: string | Blob }): Promise<unknown> }
let downloads: Downloads | null = null;
void claudeUse().then(u => (u ? u('downloads') : null)).then(d => { downloads = d as Downloads | null; }).catch(() => { /* not in Claude */ });
const ioMsg = (t: string) => { byId('ioMsg').textContent = t; };
/** Saves a text file: through Claude's downloads when the app runs there, else an ordinary browser download. */
async function saveFile(name: string, data: string | Blob, type: string, say: (m: string) => void): Promise<void> {
  if (downloads) {
    try { await downloads.save({ filename: name, data }); say(`Saved ${name}.`); }
    catch (e) {
      const code = (e as { code?: string })?.code;
      say(code === 'declined' ? 'Not saved.' : code === 'rate_limited' ? 'A save is already waiting for you to confirm.' : code === 'host_unavailable' ? 'This app cannot save files here; open it in a browser or on a computer.' : 'Could not save the file here.');
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say(`Saved ${name}.`);
}
// ---- print or save as PDF: one page with the key figures, the net worth chart and the assumptions ----
/** The net worth chart drawn again off screen at a fixed size, in the light theme and without animation, as a picture. */
function chartPicture(): string {
  if (!last) return '';
  const root = document.documentElement, was = root.dataset.theme;
  root.dataset.theme = 'light';
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:400px';
  document.body.appendChild(box);
  let url = '';
  try {
    const ch = echarts.init(box);
    renderNetWorth(ch, last.res, last.ms, view(), wrapperShort(S.inp), [], S.scen.list.length ? activeName() : 'This plan');
    const opt = ch.getOption() as echarts.EChartsOption;
    ch.clear(); ch.setOption({ ...opt, animation: false });
    url = ch.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff', excludeComponents: ['dataZoom', 'toolbox', 'graphic'] });
    ch.dispose();
  } catch { url = ''; }
  box.remove();
  if (was === undefined) delete root.dataset.theme; else root.dataset.theme = was;
  return url;
}
function buildPrint(): void {
  if (!last) return;
  const v = view();
  byId('printSum').innerHTML = summaryHtml({
    plan: S.scen.list.length ? activeName() : 'Your plan', today: fmtDate(S.inp.startDate),
    headline: [...byId('headline').querySelectorAll('.hm')].map(x => x.textContent).join(' · ') || byId('headline').textContent || '',
    subline: byId('subline').textContent ?? '',
    kpis: [...byId('kpis').children].map(k => [k.querySelector('b')?.textContent ?? '', k.querySelector('span')?.textContent ?? '']),
    chart: chartPicture(), chartTitle: `Net worth by account, ${v.basisLabel}`, legend: netWorthKeys(wrapperShort(S.inp), 'Total', S.inp.things.length > 0),
    events: [...byId('ev1').querySelectorAll('[data-ev]')].map(b => (b.textContent ?? '').replace('›', '').trim()),
    rows: summaryRows(S.inp, S.cur),
    note: "A planning model, not financial advice: it simplifies the tax rules and cannot know everything about your situation. Amounts in " + (S.cur === 'EUR' ? '€' : 'DKK') + ', ' + v.basisLabel + '. Made with plan.kontoro.app.',
  });
}
let printing = false;
addEventListener('beforeprint', () => { if (!printing) buildPrint(); });
byId('printBtn').onclick = () => { buildPrint(); printing = true; try { print(); } finally { printing = false; } };

byId('exportBtn').onclick = () => {
  const today = new Date().toISOString().slice(0, 10);
  void saveFile(backupName(today), backupText(savedPart(), today), 'application/json', ioMsg);
};
byId('importBtn').onclick = () => byId<HTMLInputElement>('importFile').click();
byId('importFile').addEventListener('change', async e => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  if (/\.xlsx$/i.test(f.name)) { await openSheet(f); return; }
  if (f.size > 5_000_000) { ioMsg('That file is too large to be an export from this app.'); return; }
  const text = await f.text();
  // a balances file from Kontoro: its own dialog
  let json: unknown = null;
  try { json = JSON.parse(text); } catch { /* parseBackup says what is wrong */ }
  if (looksLikeSnapshot(json)) {
    const k = parseSnapshot(json);
    if ('error' in k) ioMsg(k.error); else openKontoro(k.snap);
    return;
  }
  const b = parseBackup(text, inputsFrom);
  if ('error' in b) { ioMsg(b.error); return; }
  const before = { c: S.track.checkins.length, p: S.track.plans.length };
  pushHistory('the import');
  S.cur = b.cur; S.real = b.real; S.track = mergeTrack(S.track, b.track);
  if (b.scen) { S.base = b.inp; S.scen = b.scen; reapply(); } else loadIntoBaseline(b.inp);
  save(); taxSel.value = S.inp.taxSystem; setSeg(); fillFields(); renderCheckInForm(); update();
  const nc = S.track.checkins.length - before.c, np = S.track.plans.length - before.p;
  ioMsg(`Imported ${b.exported ? `the export of ${fmtDate(b.exported)}` : 'the file'}: its inputs replace yours (Undo brings yours back)${nc > 0 || np > 0 ? `; ${[nc > 0 ? `${nc} check-in${nc === 1 ? '' : 's'}` : '', np > 0 ? `${np} plan${np === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')} added` : ''}.`);
});

// ---- prefill from a spreadsheet: the values found are listed for the user to tick ----
let sheetFound: Found[] = [], sheetName = '';
const sheetDlg = byId<HTMLDialogElement>('sheetDlg');
const labelOf = (key: string) => { const fd = FIELD_BY_KEY.get(key); return !fd ? key : typeof fd.label === 'function' ? fd.label(S.inp) : fd.label; };
function sheetRows(): void {
  const rate = byId<HTMLSelectElement>('sheetCur').value === 'eur' ? S.inp.eurDkk : 1;
  const pos = (k: string) => FIELDS.findIndex(f => f.key === k);
  const rows = findInputs(sheetBook, rate).sort((a, b) => pos(a.key) - pos(b.key)); // in the form's order
  sheetFound = rows;
  byId('sheetRows').innerHTML = rows.map((x, i) => {
    const fd = FIELD_BY_KEY.get(x.key)!;
    const kind = 'kind' in fd ? fd.kind : 'num';
    const bad = fieldError(fd, x.value) !== null;
    const fmt = (val: number) => kind === 'money' ? fmtMoneyExact(val, S.cur, S.inp.eurDkk) : kind === 'pct' ? `${(val * 100).toLocaleString('da-DK', { maximumFractionDigits: 2 })}%` : String(val);
    const now = S.inp[x.key], where = sheetBook.length > 1 ? `${x.sheet} ${x.ref}` : x.ref;
    return `<tr><td><input type="checkbox" id="sh${i}" ${bad ? 'disabled' : 'checked'} aria-label="Use ${esc(labelOf(x.key))}"></td><td><label for="sh${i}">${esc(labelOf(x.key))}</label></td><td><span class="src">${esc(where)}</span> “${esc(x.label)}”</td><td>${typeof now === 'number' ? `<span class="cur">${esc(fmt(now))} →</span>` : ''}<b>${esc(fmt(x.value))}</b>${bad ? '<br><span class="src">out of range, skipped</span>' : ''}</td></tr>`;
  }).join('');
  byId<HTMLButtonElement>('sheetApply').disabled = rows.length === 0;
}
let sheetBook: Awaited<ReturnType<typeof readXlsx>> = [];
async function openSheet(f: File): Promise<void> {
  if (f.size > 20_000_000) { ioMsg('That spreadsheet is too large to read here.'); return; }
  try { sheetBook = await readXlsx(await f.arrayBuffer()); }
  catch { ioMsg('Could not read that file as an Excel workbook (.xlsx).'); return; }
  sheetName = f.name;
  sheetRows();
  if (!sheetFound.length) { ioMsg(`Found no labelled values to use in ${f.name}. Labels like "Salary", "Inflation", "Bank" or "Pension" next to a number are read.`); return; }
  byId('sheetFrom').textContent = `Found ${sheetFound.length} value${sheetFound.length === 1 ? '' : 's'} in ${f.name}, read next to labels like "Salary" or "Bank". Check them before using them: the file stays on this device.`;
  sheetDlg.showModal();
}
byId('sheetCur').addEventListener('change', sheetRows);
sheetDlg.addEventListener('close', () => {
  if (sheetDlg.returnValue !== 'apply') return;
  const use = sheetFound.filter((x, i) => byId<HTMLInputElement>(`sh${i}`).checked && fieldError(FIELD_BY_KEY.get(x.key)!, x.value) === null);
  if (!use.length) { ioMsg('Nothing was changed.'); return; }
  pushHistory('the spreadsheet import');
  const next = { ...S.inp } as Record<string, unknown>;
  for (const x of use) next[x.key] = x.value;
  const toBase = inScenario();
  if (toBase) editBaseline(() => inputsFrom({ ...S.base, ...Object.fromEntries(use.map(x => [x.key, x.value])) }));
  else S.inp = inputsFrom(next);
  save(); taxSel.value = S.inp.taxSystem; fillFields(); update();
  ioMsg(`Used ${use.length} value${use.length === 1 ? '' : 's'} from ${sheetName}${toBase ? ' in the baseline, which every scenario builds on' : ''} (Undo brings yours back).`);
});

initKontoro(m => { taxSel.value = S.inp.taxSystem; fillFields(); renderCheckInForm(); update(); ioMsg(m); });
setSeg(); renderFields(); renderStaticPanels(); renderCheckInForm();
initCharts(); update();
void cloud.start();

/** A home sent from the apartment analyzer in the address (#home=…, docs/HOME_LINK.md): added to the plan shown, Undo takes it out. */
function takeHomeLink(): void {
  const L = readHomeLink(location.hash, S.inp);
  if (L === 'none') return;
  history.replaceState(null, '', location.pathname + location.search);
  if (L === 'bad') { sayInBar('That home link could not be read: it may be cut short or from a newer version. Nothing was changed.'); return; }
  pushHistory(`adding "${L.home.name}"`);
  S.inp = { ...S.inp, homes: [...S.inp.homes, { ...L.home, id: newItemId('h') }] }; save();
  fillFields(); update();
  const rentNote = L.rent !== null && Math.abs(L.rent - S.inp.rent) >= 50 ? ` It compared it with renting a similar flat at ${fmtMoneyExact(L.rent, 'DKK', S.inp.eurDkk)} a month; your rent under Housing stays as it is.` : '';
  sayInBar(`Added "${L.home.name}" from ${L.from} as home ${S.inp.homes.length}: check its dates and loans under Homes.${rentNote}`, true);
  byId('homes').closest('details')?.setAttribute('open', '');
  byId(`h${S.inp.homes.length - 1}_name`)?.scrollIntoView({ block: 'center' });
}
takeHomeLink();
addEventListener('hashchange', takeHomeLink);

// plan.kontoro.app only: installable, and usable offline once visited (public/sw.js, public/manifest.webmanifest).
// Not inside Claude, nor in a copy opened from a file, where neither file exists.
if (/(^|\.)kontoro\.app$/.test(location.hostname) && location.protocol === 'https:') {
  const link = document.createElement('link');
  link.rel = 'manifest'; link.href = 'manifest.webmanifest';
  document.head.appendChild(link);
  if ('serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* private mode, blocked: the page works without it */ }); });
}
