// The scenario bar under the header: the plans (the baseline and its what-ifs), which one is shown and
// edited, and adding, renaming, duplicating, clearing and deleting scenarios. Also what tells you which
// plan you are editing: the strip at the top of the form and its list of changes.
import { esc } from './format';
import { byId } from './inputs';
import { S, activeName, planNameOf, inScenario, pushHistory, reapply, save, switchPlan } from './state';
import {
  BASE, BASE_NAME, MAX_SCENARIOS, NAME_MAX, addScenario, changeCount, copyName, deleteScenario, findScenario,
  adoptChange, marketChanges, renameScenario, revertChild, revertInput, revertItem, scenarioFromPlan, shortName, starters, type Changes,
} from './scenarios';
import type { Inputs } from '../engine';
import { changeLines, type Revert } from './scenarioText';
import { FIELD_BY_KEY, freeId, labelOf } from './schema';

type Mode = 'idle' | 'new' | 'rename';
let mode: Mode = 'idle';
let menuOpen = false;
/** Called after the plan shown or its inputs changed: refill the form and re-run the page. */
let changed: () => void = () => {};
/** Opens the form at a change (scenarioForm.goToChange, passed in by main). */
let goTo: (r: Revert) => void = () => {};
/** The form shows only what the scenario changes (for this visit). */
let only = false;
export const onlyChanges = () => { const s = findScenario(S.scen, S.scen.active); return only && !!s && changeCount(S.base, s) > 0; };

const changesText = (n: number) => `${n} change${n === 1 ? '' : 's'}`;

/** A message under the bar, with an Undo button when the action can be undone. */
let sayTimer: ReturnType<typeof setTimeout> | undefined;
function say(text: string, undo = false): void {
  // the bar is sticky, so its message goes after a while (not while its Undo button has focus)
  clearTimeout(sayTimer);
  if (text) {
    const tidy = () => { if (byId('sbMsg').contains(document.activeElement)) sayTimer = setTimeout(tidy, 4000); else byId('sbMsg').innerHTML = ''; };
    sayTimer = setTimeout(tidy, 9000);
  }
  // emptied first, so the same message twice in a row is announced again
  const el = byId('sbMsg');
  el.innerHTML = '';
  if (text) requestAnimationFrame(() => { el.innerHTML = `${esc(text)}${undo ? ' <button type="button" class="btn small" data-sb="undo">Undo</button>' : ''}`; });
}
export { say as sayInBar };

const nameForm = (label: string, value: string, ok: string) => `<form class="sbname" id="sbForm"><label class="sr" for="sbName">${label}</label><input id="sbName" maxlength="${NAME_MAX}" placeholder="Name, e.g. Retire at 60" value="${esc(value)}" autocomplete="off" title="Up to ${NAME_MAX} characters"><button type="submit" class="btn small sbok">${ok}</button><button type="button" class="btn small" data-sb="cancel">Cancel</button></form>`;

function chip(id: string): string {
  const s = findScenario(S.scen, id), on = S.scen.active === id;
  const n = s ? changeCount(S.base, s) : 0, mk = s ? marketChanges(S.base, s).length > 0 : false;
  const name = s ? s.name : BASE_NAME;
  return `<button type="button" role="radio" class="sbchip" data-plan="${esc(id)}" aria-checked="${on}" tabindex="${on ? 0 : -1}" title="${esc(name)}${s ? `, ${n ? changesText(n) : 'no changes yet'}` : ''}"><span class="sbn">${esc(name)}</span>${s && n ? `<span class="sbc">·&nbsp;${changesText(n)}</span>` : ''}${mk ? '<span class="sbw" aria-hidden="true">⚠</span><span class="sr">, changes market assumptions</span>' : ''}</button>`;
}

/** Which plan a new scenario starts from: the baseline or a copy of a scenario's changes; the plan shown first. */
function fromPicker(): string {
  const ids = [BASE, ...S.scen.list.map(s => s.id)];
  return `<label class="sbfrom note">Start from <select id="sbFrom">${ids.map(id => `<option value="${esc(id)}"${id === S.scen.active ? ' selected' : ''}>${esc(id === BASE ? BASE_NAME : planNameOf(id))}</option>`).join('')}</select></label>`;
}

/** Ready-made what-ifs not made yet, as buttons (`data-st`: their index in starters()). */
function starterButtons(lead: string, line = false): string {
  const names = new Set(S.scen.list.map(s => s.name));
  const b = starters(S.base).map((x, i) => (names.has(x.name) ? '' : `<button type="button" class="btn small sbst" data-st="${i}" title="${esc(x.what)}">${esc(x.name)}${x.market ? '<span class="sbw" aria-hidden="true">⚠</span>' : ''}<span class="sr">, ${esc(x.what)}</span></button>`)).join('');
  return b ? `<div class="sbstart${line ? ' line' : ''}" role="group" aria-labelledby="sbStartLab"><span class="note" id="sbStartLab">${lead}</span>${b}</div>` : '';
}

export function renderScenarioBar(): void {
  const bar = byId('scenBar'), row = byId('sbRow'), has = S.scen.list.length > 0, full = S.scen.list.length >= MAX_SCENARIOS;
  bar.dataset.on = has ? '1' : '0';
  const add = mode === 'new' ? nameForm('Name of the new scenario', '', 'Create') + (has ? fromPicker() : '') + starterButtons('Or a ready-made one:', has)
    : `<button type="button" class="btn small sbnew" id="sbNew" aria-label="New scenario"${full ? ' aria-disabled="true"' : ''}><span aria-hidden="true">+</span><span class="sbnt"> New scenario</span></button>`;
  if (!has) {
    row.innerHTML = `${add}${mode === 'new' ? '' : starterButtons('Try a what-if without changing your plan, for example:')}`;
  } else {
    const ids = [BASE, ...S.scen.list.map(s => s.id)], act = inScenario();
    const more = act ? `<div class="sbmore"><button type="button" class="btn small" id="sbMore" aria-expanded="${menuOpen}" aria-controls="sbMenu" aria-label="Actions for ${esc(activeName())}">⋯</button><div class="sbmenu" id="sbMenu"${menuOpen ? '' : ' hidden'}><button type="button" data-sb="rename">Rename</button><button type="button" data-sb="dup"${full ? ' aria-disabled="true"' : ''}>Duplicate</button><button type="button" data-sb="clear">Clear all changes</button><button type="button" data-sb="del">Delete</button></div></div>` : '';
    row.innerHTML = mode === 'rename' && act
      ? `<span class="sblab">Rename "${esc(activeName())}"</span>${nameForm(`New name for ${esc(activeName())}`, activeName(), 'Save')}`
      : `<span class="sblab" id="sbLab">Plan</span><div class="sbchips" role="radiogroup" aria-label="Plan shown and edited">${ids.map(chip).join('')}</div>`
        + `<label class="sbsel"><span class="sr">Plan</span><select id="sbSelect">${ids.map(id => { const s = findScenario(S.scen, id); return `<option value="${esc(id)}"${id === S.scen.active ? ' selected' : ''}>${esc(s ? s.name : BASE_NAME)}${s && marketChanges(S.base, s).length ? ' ⚠ (changes market assumptions)' : ''}</option>`; }).join('')}</select></label>`
        // the actions menu waits while a new scenario is being named
        + `${add}${mode === 'new' ? '' : more}`;
  }
  if (mode !== 'idle') { const i = byId<HTMLInputElement>('sbName'); i?.focus(); i?.select(); }
  renderStrip();
  measure();
}

/** The strip at the top of the form: which plan you are editing, and in a scenario its changes. */
export function renderStrip(): void {
  const el = byId('editStrip'), s = findScenario(S.scen, S.scen.active);
  byId('legend').classList.toggle('inscen', !!s);
  document.title = s ? `${s.name}: Net Worth Planner` : 'Net Worth Planner for Denmark, Spain and Switzerland: pension, investing, home and tax';
  byId('eyebrow').textContent = s ? `Scenario: ${s.name}` : S.scen.list.length ? BASE_NAME : '';
  byId('eyebrow').hidden = !S.scen.list.length;
  byId('eyebrow').classList.toggle('scen', !!s);
  byId('reset').textContent = s ? "Clear this scenario's changes" : 'Reset to defaults';
  if (!S.scen.list.length) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  if (!s) { el.innerHTML = '<p>Editing the <b>baseline</b>. Changes here reach every scenario that hasn\'t changed the same input.</p>'; return; }
  const L = changeLines(S.base, s, S.cur), open = el.querySelector('details')?.open ?? false;
  const mk = marketChanges(S.base, s).map(k => { const f = FIELD_BY_KEY.get(k)!; return `${labelOf(f, S.inp).toLowerCase()} ${L.find(l => l.revert.kind === 'input' && l.revert.key === k)?.text.split(': ').slice(1).join(': ') ?? ''}`; });
  el.innerHTML = `<p>Editing <b>${esc(s.name)}</b>. Changes apply to this scenario only; today's balances and dates come from the baseline.${S.scen.compare.includes(BASE) ? ' The baseline is the dashed line on the net worth chart; untick it under Compare with.' : ''}</p>`
    + (mk.length ? `<p class="sbmk">⚠ This scenario changes market assumptions (${esc(mk.join('; '))}). Its results differ partly because of the markets, not only your choices.</p>` : '')
    + (L.length ? `<details${open ? ' open' : ''}><summary>Show the ${changesText(L.length)}</summary><ul class="chglist">${L.map((l, i) => `<li><button type="button" class="linkb chgo" data-go="${i}" title="Go to this input"><span class="vh">Go to </span>${esc(l.text)}</button><button type="button" class="chipb" data-rv="${i}" aria-label="Put back the baseline's: ${esc(l.text)}">↺</button><button type="button" class="chipb adopt" data-ad="${i}" title="Make this the baseline's too" aria-label="Use in the baseline: ${esc(l.text)}">Use in baseline</button></li>`).join('')}</ul></details>`
      + `<div class="btns"><button type="button" class="btn small" id="onlyChg" aria-pressed="${only}">Show only the changes</button>${only ? '<span class="note">Other inputs are hidden.</span>' : ''}</div>`
      : '<p class="note">No changes yet: edit any input below. Today\'s balances stay the baseline\'s.</p>');
}

/** Puts one change of the active scenario back to the baseline's. */
export function revert(r: Revert, what: string): void {
  pushHistory(`putting back ${what}`);
  const id = S.scen.active;
  S.scen = r.kind === 'input' ? revertInput(S.scen, id, r.key) : r.kind === 'item' ? revertItem(S.scen, id, r.list, r.id, r.field) : revertChild(S.scen, id, r.date);
  reapply(); save(); changed();
}

/**
 * Makes one change of the active scenario the baseline's too: the baseline takes its value, so the scenario no
 * longer differs there. Other scenarios that don't change it follow the baseline, as with any baseline edit.
 */
export function adopt(r: Revert, what: string): void {
  const next = adoptChange(S.base, S.scen, S.scen.active, r);
  if (!next) return;
  pushHistory(`using ${what} in the baseline`);
  S.base = next.base; S.scen = next.st;
  reapply(); save(); changed();
  const others = S.scen.list.length > 1 ? ' Other scenarios that don\'t change it follow the baseline.' : '';
  say(`${what[0].toUpperCase()}${what.slice(1)}: the baseline now has this too.${others}`, true);
}

/** The bar's height, for the sticky form and scrolling to a field below it. */
function measure(): void {
  const bar = byId('scenBar');
  document.documentElement.style.setProperty('--sbh', bar.dataset.on === '1' ? `${bar.offsetHeight}px` : '0px');
}

const FULL = `You have ${MAX_SCENARIOS} scenarios, the most kept. Delete one to add another.`;

/** `changes`: a ready-made one's; `told`: the message, else the one for a new or duplicated scenario. */
function create(name: string, from = BASE, dup = false, changes?: Changes, told?: () => string, undo = false): void {
  const fresh = addScenario(S.scen, freeId('s', S.scen.list.map(s => s.id)), name, from, changes);
  if (!fresh) { say(FULL); return; }
  only = false;
  pushHistory(dup ? `duplicating "${planNameOf(from)}"` : from !== BASE ? `adding a scenario from "${planNameOf(from)}"` : 'adding a scenario', false);
  S.scen = fresh; reapply(); save();
  mode = 'idle'; menuOpen = false;
  say(told ? told() : dup ? `Duplicated as "${activeName()}"; you are editing the copy.` : `Created "${activeName()}". Edits now change this scenario only.`, undo);
  changed();
  focusChip();
}

/** A ready-made what-if (index in starters()) as a new scenario. */
function startWith(i: number): void {
  const x = starters(S.base)[i];
  if (x) create(x.name, BASE, false, x.changes, () => `Created "${activeName()}": ${x.what}. Edit it like any scenario; the baseline is unchanged.`, true);
}

/**
 * A saved plan as a new scenario, shown: what its inputs change from today's baseline. Its balances and
 * dates are not used: today's are the baseline's. Nothing is made when it has no changes ('same') or
 * the most scenarios are kept ('full'); the caller says so where the user is.
 */
export function tryAsScenario(name: string, inputs: Inputs): 'done' | 'same' | 'full' {
  if (S.scen.list.length >= MAX_SCENARIOS) return 'full';
  const fresh = scenarioFromPlan(S.scen, S.base, freeId('s', S.scen.list.map(s => s.id)), shortName(name), inputs);
  if (!fresh) return 'full';
  if (!changeCount(S.base, findScenario(fresh, fresh.active)!)) return 'same';
  pushHistory(`trying "${name}" as a scenario`, false);
  S.scen = fresh; reapply(); save();
  mode = 'idle'; menuOpen = false;
  const n = changeCount(S.base, findScenario(S.scen, S.scen.active)!);
  say(`Trying "${activeName()}": ${changesText(n)} from your baseline.`, true);
  changed();
  // the results are at the top of the page: the headline and its comparison with the baseline
  window.scrollTo({ top: 0 });
  focusChip();
  return 'done';
}
export { FULL as SCENARIOS_FULL };

/** Focus on the plan control that is showing: the active chip, or the select on narrow screens. */
const focusChip = () => [document.querySelector<HTMLElement>('#sbRow .sbchip[aria-checked=true]'), byId('sbSelect'), byId('sbNew')].find(e => e && e.offsetParent !== null)?.focus();

function action(a: string): void {
  const s = findScenario(S.scen, S.scen.active);
  if (a === 'undo') { byId('undo').click(); say(''); focusChip(); return; }
  if (a === 'cancel') { mode = 'idle'; renderScenarioBar(); (byId('sbNew') ?? byId('sbMore'))?.focus(); return; }
  if (!s) return;
  menuOpen = false;
  if (a === 'rename') { mode = 'rename'; renderScenarioBar(); return; }
  if (a === 'dup') { create(copyName(S.scen, s.id), s.id, true); return; }
  const n = changeCount(S.base, s);
  if (a === 'clear') {
    if (!n) { say(`"${s.name}" has no changes to clear.`); renderScenarioBar(); return; }
    pushHistory('clearing the changes');
    S.scen = { ...S.scen, list: S.scen.list.map(x => (x.id === s.id ? { ...x, changes: {} } : x)) };
    reapply(); save();
    say(`Cleared the ${changesText(n)} in "${s.name}". Undo brings them back.`, true);
    changed(); byId('sbMore')?.focus(); return;
  }
  if (a === 'del') {
    pushHistory(`deleting "${s.name}"`, false);
    S.scen = deleteScenario(S.scen, s.id); reapply(); save();
    say(`Deleted "${s.name}"${n ? ` and its ${changesText(n)}` : ''}.`, true);
    changed(); focusChip();
  }
}

/** Shows another plan: no Undo step, since switching changes nothing. */
export function showPlan(id: string): void {
  if (id === S.scen.active) return;
  mode = 'idle'; menuOpen = false; only = false; say('');
  switchPlan(id); changed(); focusChip();
}

export function initScenarioBar(onChange: () => void, onGo: (r: Revert) => void): void {
  changed = onChange; goTo = onGo;
  const bar = byId('scenBar');
  bar.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const c = t.closest<HTMLElement>('.sbchip');
    if (c) { showPlan(c.dataset.plan!); return; }
    const st = t.closest<HTMLElement>('[data-st]');
    if (st) { startWith(+st.dataset.st!); return; }
    if (t.closest('#sbNew')) {
      if (S.scen.list.length >= MAX_SCENARIOS) { say(FULL); return; }
      mode = 'new'; menuOpen = false; renderScenarioBar(); return;
    }
    if (t.closest('#sbMore')) { menuOpen = !menuOpen; renderScenarioBar(); if (menuOpen) byId('sbMenu').querySelector<HTMLElement>('button')?.focus(); return; }
    const b = t.closest<HTMLElement>('[data-sb]');
    if (b && b.getAttribute('aria-disabled') !== 'true') action(b.dataset.sb!);
    else if (b) say(FULL);
  });
  bar.addEventListener('submit', e => {
    e.preventDefault();
    const name = byId<HTMLInputElement>('sbName').value;
    if (mode === 'new') {
      const from = (document.getElementById('sbFrom') as HTMLSelectElement | null)?.value ?? BASE;
      const src = findScenario(S.scen, from), n = src ? changeCount(S.base, src) : 0;
      create(name, from, false, undefined, src ? () => `Created "${activeName()}" from "${src.name}"${n ? ` with its ${changesText(n)}` : ''}. Edits change "${activeName()}" only; "${src.name}" stays as it is.` : undefined);
      return;
    }
    const s = findScenario(S.scen, S.scen.active);
    if (s && name.trim() && name.trim() !== s.name) { pushHistory(`renaming "${s.name}"`, false); S.scen = renameScenario(S.scen, s.id, name); save(); say(`Renamed to "${activeName()}".`); }
    mode = 'idle'; renderScenarioBar(); changed(); byId('sbMore')?.focus();
  });
  bar.addEventListener('change', e => { if ((e.target as HTMLElement).id === 'sbSelect') showPlan((e.target as HTMLSelectElement).value); });
  bar.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.key === 'Escape') {
      if (mode !== 'idle') { e.preventDefault(); action('cancel'); return; }
      if (menuOpen) { e.preventDefault(); menuOpen = false; renderScenarioBar(); byId('sbMore')?.focus(); return; }
    }
    if (t.closest('#sbMenu') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const items = [...byId('sbMenu').querySelectorAll<HTMLElement>('button')], k = items.indexOf(t);
      e.preventDefault();
      items[(k + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
      return;
    }
    if (!t.classList.contains('sbchip')) return;
    const chips = [...bar.querySelectorAll<HTMLElement>('.sbchip')], i = chips.indexOf(t);
    const j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % chips.length
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + chips.length) % chips.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? chips.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    showPlan(chips[j].dataset.plan!);
  });
  // leaving the actions menu with Tab closes it
  bar.addEventListener('focusout', e => {
    const to = (e as FocusEvent).relatedTarget as HTMLElement | null;
    if (menuOpen && (e.target as HTMLElement).closest('.sbmore') && to && !to.closest('.sbmore')) { menuOpen = false; byId('sbMore')?.setAttribute('aria-expanded', 'false'); byId('sbMenu').hidden = true; }
  });
  // a click outside the actions menu closes it
  document.addEventListener('click', e => {
    if (menuOpen && !(e.target as HTMLElement).closest('.sbmore')) { menuOpen = false; renderScenarioBar(); }
  });
  byId('editStrip').addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t.closest('#onlyChg')) {
      only = !only; changed();
      byId('onlyChg')?.focus();
      return;
    }
    const go = t.closest<HTMLElement>('[data-go]'), sc = findScenario(S.scen, S.scen.active);
    if (go && sc) { const l = changeLines(S.base, sc, S.cur)[+go.dataset.go!]; if (l) goTo(l.revert); return; }
    const ad = t.closest<HTMLElement>('[data-ad]');
    if (ad && sc) {
      const l = changeLines(S.base, sc, S.cur)[+ad.dataset.ad!];
      if (l) adopt(l.revert, l.text.split(':')[0]);
      (byId('editStrip').querySelector<HTMLElement>('summary') ?? byId('onlyChg') ?? byId('editStrip')).focus();
      return;
    }
    const b = t.closest<HTMLElement>('[data-rv]'), s = sc;
    if (!b || !s) return;
    const l = changeLines(S.base, s, S.cur)[+b.dataset.rv!];
    if (l) revert(l.revert, l.text.split(':')[0]);
    (byId('editStrip').querySelector<HTMLElement>('summary') ?? byId('onlyChg') ?? byId('editStrip')).focus();
  });
  new ResizeObserver(measure).observe(bar);
  renderScenarioBar();
}
