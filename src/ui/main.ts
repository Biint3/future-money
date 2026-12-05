// Page entry: wires controls to state, runs the engine and renders.
import * as echarts from 'echarts';
import * as E from '../engine';
import { esc } from './format';
import { fillFields, readField, refreshShown, renderFields } from './inputs';
import { homeClick, homeToggle, renderHomeReadouts } from './homes';
import { careerClick, renderCareerReadouts } from './career';
import { S, canUndo, resetInputs, save, saveListeners, undo, view, pushHistory } from './state';
import { wrapperShort } from './schema';
import { renderSummary, type McView } from './summary';
import { renderStaticPanels, renderTable } from './panels';
import { netWorthKeys, renderNetWorth } from './charts/netWorth';
import { incomeUseKeys, renderIncomeUse } from './charts/incomeUse';
import { fanCaption, fanKeys, renderFan } from './charts/fan';
import { McRunner } from './mc';
import { Cloud, type CloudStatus } from './cloud';
import { renderCheckInForm, renderTrack, trackClick } from './trackPanel';
import { renderToday } from './today';
import { Z, pointYear, rangeFromIndices, renderZoomBar, renderZoomNotes, saveRange, zoomControl } from './zoom';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let c1: echarts.ECharts, c2: echarts.ECharts, c3: echarts.ECharts, c4: echarts.ECharts;
function initCharts(): void {
  c1 = echarts.init(byId('chart1')); c2 = echarts.init(byId('chart2')); c3 = echarts.init(byId('chart3')); c4 = echarts.init(byId('chart4'));
  c1.on('datazoom', onChartZoom);
  const ro = new ResizeObserver(() => { c1.resize(); c2.resize(); c3.resize(); c4.resize(); });
  ['chart1', 'chart2', 'chart3', 'chart4'].forEach(id => ro.observe(byId(id)));
}

// ---- Monte Carlo: runs in a worker after each change; the deterministic view never waits for it ----
let mc: E.McSummary | null = null;
let mcKey = '';      // inputs the current summary belongs to
let pendingKey = ''; // inputs of the latest request
let last: { res: E.RunResult; ms: E.Milestones } | null = null;
const status = (t: string) => { byId('mcStatus').textContent = t; };
const runner = new McRunner({
  progress: (done, runs) => status(`Simulating ${runs.toLocaleString('da-DK')} markets… ${Math.round(done / runs * 100)}%`),
  done: (summary, ms, where) => {
    mc = summary; mcKey = pendingKey;
    status(''); void ms; void where;
    renderMc();
  },
});

function renderMc(): void {
  if (!last) return;
  const v = view(), stale = mcKey !== pendingKey;
  const mcv: McView = { summary: mc, stale };
  renderSummary(last.res, last.ms, v, mcv);
  byId('pbFig').textContent = byId('kpis').querySelector('b')?.textContent ?? '';
  byId('pbSub').textContent = byId('kpis').querySelector('span')?.textContent ?? '';
  (byId('undo') as HTMLButtonElement).disabled = !canUndo();
  byId('fig3').classList.toggle('stale', stale);
  if (mc) renderFan(c3, mc, S.inp, v);
  renderTable(last.res, v, stale ? null : mc);
}

function update(): void {
  refreshShown();
  const res = E.run(S.inp, { points: true }), v = view();
  const ms = E.milestones(res, S.real);
  last = { res, ms };
  const key = JSON.stringify(S.inp);
  if (key !== pendingKey) {
    pendingKey = key;
    if (key !== mcKey) { status('Simulating…'); runner.request(S.inp); }
  }
  renderZoomBar(...planYears(res)); renderZoomNotes();
  byId('keys1').innerHTML = netWorthKeys(wrapperShort(S.inp));
  byId('c1cap').textContent = `Stacked by where the money sits. Home equity is value minus mortgage and bank loan.${v.real ? " In today's money: home values and investments grow only by what they earn above inflation." : ''}`;
  renderNetWorth(c1, res, ms, v, wrapperShort(S.inp));
  byId('keys2').innerHTML = incomeUseKeys();
  renderIncomeUse(c2, res, v);
  renderHomeReadouts(res, v);
  renderCareerReadouts();
  byId('keys3').innerHTML = fanKeys();
  byId('c3cap').textContent = fanCaption(S.inp, E.MC_RUNS);
  renderToday(S.inp, v);
  renderTrack(c4, v);
  renderMc();
}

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
taxSel.innerHTML = Object.entries(E.TAX_SYSTEM_NAMES).map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('');
taxSel.value = S.inp.taxSystem;
taxSel.addEventListener('change', () => { pushHistory(); S.inp.taxSystem = taxSel.value as E.TaxSystemId; save(); update(); });

const setSeg = () => {
  byId('curEUR').setAttribute('aria-pressed', String(S.cur === 'EUR')); byId('curDKK').setAttribute('aria-pressed', String(S.cur === 'DKK'));
  byId('basisReal').setAttribute('aria-pressed', String(S.real)); byId('basisNom').setAttribute('aria-pressed', String(!S.real));
};
byId('curEUR').onclick = () => { S.cur = 'EUR'; setSeg(); fillFields(); renderCheckInForm(); save(); update(); };
byId('curDKK').onclick = () => { S.cur = 'DKK'; setSeg(); fillFields(); renderCheckInForm(); save(); update(); };
byId('basisReal').onclick = () => { S.real = true; setSeg(); save(); update(); };
byId('basisNom').onclick = () => { S.real = false; setSeg(); save(); update(); };
byId('fields').addEventListener('change', e => {
  const t = e.target as HTMLInputElement | HTMLSelectElement | null;
  if (t?.id && /^(f_|h\d+_|c\d+_)/.test(t.id) && readField(t)) update();
});
byId('fields').addEventListener('click', e => { const t = e.target as HTMLElement; if (homeClick(t) || careerClick(t)) update(); });
byId('fields').addEventListener('toggle', e => homeToggle(e.target as HTMLElement), true);
byId('undo').onclick = () => { if (undo()) { taxSel.value = S.inp.taxSystem; fillFields(); save(); update(); } };
byId('reset').onclick = () => { resetInputs(); taxSel.value = S.inp.taxSystem; fillFields(); save(); update(); };
byId('trackCard').addEventListener('click', e => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-tr="loadplan"]')) pushHistory();
  if (trackClick(t, last?.res ?? null, () => { taxSel.value = S.inp.taxSystem; fillFields(); })) update();
});
const tabs: [string, string][] = [['tabT', 'panelT'], ['tabC', 'panelC'], ['tabA', 'panelA']];
tabs.forEach(([t, p]) => {
  byId(t).onclick = () => tabs.forEach(([t2, p2]) => { byId(t2).setAttribute('aria-selected', String(t2 === t)); byId(p2).hidden = p2 !== p; });
});
new MutationObserver(() => update()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => update()); } catch { /* old browsers */ }

// ---- first visit: point at the inputs that matter most, until the first change ----
const firstRun = byId('firstRun');
const SEEN = 'nw-proj-seen';
const seen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return false; } };
const markSeen = () => { firstRun.hidden = true; try { localStorage.setItem(SEEN, '1'); } catch { /* blocked */ } };
firstRun.hidden = S.savedAt > 0 || seen();
saveListeners.add(markSeen);
byId('firstRunOk').onclick = markSeen;

// ---- save status and the cloud copy ----
const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function showSave(st: CloudStatus): void {
  const who = st.email ? esc(st.email) : 'your Claude account';
  const text: Record<CloudStatus['state'], string> = {
    local: 'Saved in this browser only. Open the app in Claude, signed in, to keep a private copy in your account.',
    connecting: 'Saved in this browser. Connecting to your account…',
    synced: `Saved privately to ${who} and this browser${st.at ? `, ${fmtTime(st.at)}` : ''}.`,
    saving: `Saving to ${who}…`,
    error: 'Saved in this browser. Could not reach your account just now; it will try again on your next change.',
    signedOut: 'Saved in this browser only. Sign in to Claude to keep a private copy in your account.',
  };
  byId('saveNote').dataset.s = st.state;
  byId('saveText').innerHTML = text[st.state];
}
const cloud = new Cloud(showSave, () => {
  taxSel.value = S.inp.taxSystem; setSeg(); fillFields(); renderCheckInForm(); update();
});

setSeg(); renderFields(); renderStaticPanels(); renderCheckInForm();
initCharts(); update();
void cloud.start();
