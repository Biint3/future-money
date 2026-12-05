// Page entry: wires controls to state, runs the engine and renders.
import * as echarts from 'echarts';
import * as E from '../engine';
import { esc } from './format';
import { fillFields, readField, renderFields } from './inputs';
import { S, resetInputs, save, undo, view, pushHistory } from './state';
import { renderSummary } from './summary';
import { renderStaticPanels, renderTable } from './panels';
import { netWorthKeys, renderNetWorth } from './charts/netWorth';
import { incomeUseKeys, renderIncomeUse } from './charts/incomeUse';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let c1: echarts.ECharts, c2: echarts.ECharts;
function initCharts(): void {
  c1 = echarts.init(byId('chart1')); c2 = echarts.init(byId('chart2'));
  const ro = new ResizeObserver(() => { c1.resize(); c2.resize(); });
  ro.observe(byId('chart1')); ro.observe(byId('chart2'));
}

function update(): void {
  const res = E.run(S.inp), v = view();
  const ms = E.milestones(res, S.real);
  renderSummary(res, ms, v);
  byId('keys1').innerHTML = netWorthKeys();
  renderNetWorth(c1, res, ms, v);
  byId('keys2').innerHTML = incomeUseKeys();
  renderIncomeUse(c2, res, v);
  renderTable(res, v);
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
byId('curEUR').onclick = () => { S.cur = 'EUR'; setSeg(); fillFields(); save(); update(); };
byId('curDKK').onclick = () => { S.cur = 'DKK'; setSeg(); fillFields(); save(); update(); };
byId('basisReal').onclick = () => { S.real = true; setSeg(); save(); update(); };
byId('basisNom').onclick = () => { S.real = false; setSeg(); save(); update(); };
byId('fields').addEventListener('change', e => {
  const t = e.target as HTMLInputElement | HTMLSelectElement | null;
  if (t?.id?.startsWith('f_') && readField(t)) update();
});
byId('undo').onclick = () => { if (undo()) { taxSel.value = S.inp.taxSystem; fillFields(); save(); update(); } };
byId('reset').onclick = () => { resetInputs(); taxSel.value = S.inp.taxSystem; fillFields(); save(); update(); };
const tabs: [string, string][] = [['tabT', 'panelT'], ['tabC', 'panelC'], ['tabA', 'panelA']];
tabs.forEach(([t, p]) => {
  byId(t).onclick = () => tabs.forEach(([t2, p2]) => { byId(t2).setAttribute('aria-selected', String(t2 === t)); byId(p2).hidden = p2 !== p; });
});
new MutationObserver(() => update()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => update()); } catch { /* old browsers */ }

setSeg(); renderFields(); renderStaticPanels();
initCharts(); update();
